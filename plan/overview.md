# Makeup Live — Overview

> **Status:** DISETUJUI (7 Des 2026), **direvisi 9 Des 2026** setelah tanggapan klien (D5, D6 diubah; D11–D12 baru). Lihat §9.
>
> **Lokasi:** masih POC dan mungkin di luar arsitektur Bagdja, jadi plan + kode ada di `project/makeup-live/` (plan di `plan/`, kode di `makeup-live-web/`), bukan di `plan/` dan `app/` induk. Bila naik ke Tahap 1, dipindah dan diintegrasikan ke infra Bagdja.
>
> **Hubungan dengan dokumen lain:**
> - [`poc-plan.md`](poc-plan.md) berisi rencana eksekusi POC (web untuk pengguna akhir, tanpa backend).
> - [`plan/architecture/overview.md`](../../../plan/architecture/overview.md) memuat prinsip platform dan konvensi App baru. Makeup Live baru masuk Peta Komponen bila naik ke Tahap 1 (multi-tenant).
> - [`plan/event-service/OVERVIEW.md`](../../../plan/event-service/OVERVIEW.md) akan menjadi jalur statistik try-on di Tahap 1.
> - [`plan/twa-builder/plan.md`](../../../plan/twa-builder/plan.md) dan [`plan/twa-builder/capacitor-and-ios-agent-plan.md`](../../../plan/twa-builder/capacitor-and-ios-agent-plan.md) adalah jalur pembuatan APK (§5.1).
>
> **Kenapa dokumen ini ada:** brand kosmetik, terutama brand lokal, ingin calon pembeli bisa **mencoba produk secara virtual** sebelum membeli. Bagdja butuh demo yang bisa langsung dicoba prospek (jalur C: custom app) dan bisa diubah ke brand lain dalam hitungan menit.

---

## 1. Deskripsi

**Makeup Live** adalah aplikasi **virtual try-on** berbasis kamera. Pengguna membuka web, mengizinkan kamera, lalu memilih **kategori → brand → produk → shade**, dan efeknya langsung terpasang di wajah atau rambutnya secara real-time (augmented reality).

Kategori awal:

| Kategori | Area | Teknik |
|---|---|---|
| Lipstik | Bibir | Face landmark → mask bibir |
| Blush on | Pipi | Face landmark → gradasi lembut |
| Eyeshadow | Kelopak mata | Face landmark → mask kelopak + gradasi |
| Cat rambut | Rambut | Segmentasi rambut → recolor |
| Hairstyle | Bentuk wajah → gaya rambut | Rasio landmark → klasifikasi bentuk wajah → rekomendasi (+ overlay 2D bila sempat) |

Menyusul setelah POC: eyeliner, alis, foundation/cushion (paling sulit), dan softlens.

### 1.1 Target

- **Pembeli (B2B):** brand kosmetik. Mereka membayar karena try-on menaikkan konversi dan mengurangi salah beli shade.
- **Pengguna akhir (B2C):** konsumen brand, anonim dan tanpa login.
- **Demo:** prospek brand yang ingin melihat produknya di dalam app.

### 1.2 Fase produk

| Tahap | Bentuk | Backend | Pemicu naik tahap |
|---|---|---|---|
| **0 — POC/Demo** | Web statis, katalog dari file JSON, produk brand lokal nyata berlabel "Demo / Showcase" | Tidak ada | — |
| **1 — App multi-tenant** | Tenant = brand. Dashboard kelola shade, statistik, embed widget | App Bagdja + core service | Ada brand yang ingin mengelola shade sendiri, melihat statistik, atau membayar langganan, **atau** lebih dari ±3 brand aktif |
| **2 — Native (opsional)** | APK lewat builder Bagdja (§5.1). SDK native murni hanya untuk klien besar | Sama dengan Tahap 1 | Brand ingin app di Play Store, butuh kios di toko, atau butuh shade matching foundation |

---

## 2. Prinsip

1. **Semua proses visual di perangkat pengguna.** Kamera, deteksi wajah, dan render berjalan di browser. Video wajah **tidak pernah di-upload**. Ini privasi sekaligus hemat server (lihat prinsip arsitektur hemat VPS).
2. **Web dulu, native menyusul.** Hambatan bagi konsumen paling rendah (cukup klik link) dan mudah disebar lewat halaman produk, bio IG/TikTok, atau QR di kemasan dan booth.
3. **Engine tidak mengenal brand.** Engine hanya menerima parameter render (warna, opacity, finish). Brand, produk, dan harga ada di lapisan konfigurasi.
4. **Ganti brand = ganti konfigurasi, bukan kode.** Target: demo untuk prospek baru siap dalam 30–60 menit.
5. **Branding sendiri.** Makeup Live tidak memakai emas-hitam Bagdja. Cukup "by Bagdja" di footer, dengan tautan dari bagian "Aplikasi Custom" di bagdja.com.
6. **Brand nyata hanya sebagai demo yang jelas berlabel.** Judul dan teks halaman memuat "Demo / Showcase", plus catatan bahwa merek dan produk milik pemiliknya masing-masing dan app ini tidak berafiliasi. Data produk (nama, shade, harga) diambil dari listing publik, bukan aset resmi brand. (D6 direvisi 9 Des 2026)
7. **Core service tanpa logika makeup** (Tahap 1). Domain try-on tinggal di App-nya sendiri. Core service dipakai lewat endpoint generik.

---

## 3. Arsitektur

### 3.1 Tiga lapisan

```
┌──────────────────────────────────────────────────────────┐
│ Aplikasi (UI)  React + TS                                │
│  pilih kategori/brand/shade, before/after, snapshot      │
├──────────────────────────────────────────────────────────┤
│ Konfigurasi    JSON per brand / per katalog              │
│  tema, kategori, brand, produk, shade                    │
├──────────────────────────────────────────────────────────┤
│ Engine         paket TS terpisah (@makeup-live/engine)   │
│  kamera → MediaPipe (landmark + segmentasi) → WebGL      │
└──────────────────────────────────────────────────────────┘
```

### 3.2 Pipeline engine per frame

```
getUserMedia (kamera depan, 720p)
  → MediaPipe Face Landmarker (478 titik 3D)           ┐ di
  → MediaPipe Image Segmenter, kelas rambut (bila aktif)│ Web Worker
  → Bangun mask per area (bibir, pipi, kelopak, rambut) ┘ / GPU
  → Estimasi cahaya wajah (luminance rata-rata area kulit)
  → Shader WebGL per efek, ditumpuk berurutan:
      rambut → blush → eyeshadow → lipstik
  → Canvas output (mirror) + overlay UI
```

- **Penumpukan efek:** setiap kategori adalah satu "layer" dengan urutan tetap. Pengguna bisa memasang satu shade per kategori sekaligus.
- **Finish:** `matte` (blend tanpa highlight), `satin` (highlight lembut), `glossy` (specular highlight dari arah cahaya), `shimmer` (noise berkilau).
- **Stabilisasi:** landmark dihaluskan antar frame (One Euro filter) supaya bibir dan pipi tidak "bergetar".

### 3.3 Tahap 1 (multi-tenant), gambaran awal

| Kebutuhan | Dipenuhi oleh |
|---|---|
| Login staf brand, peran | auth-service + console (verifikasi JWKS, tanpa secret platform) |
| Logo, foto produk, swatch | storage/assets service |
| Statistik try-on | event-service (usage event) |
| Langganan, kuota try-on | pola billing: klaim di token → metering di event → tagihan di payment |
| Katalog shade untuk widget | API publik read-only milik App, di-cache CDN |
| Dashboard brand | App frontend Makeup Live |

Detail Tahap 1 ditulis di dokumen terpisah ketika pemicunya terjadi.

---

## 4. Model data katalog

Format JSON POC sengaja dibuat **sama bentuknya dengan calon tabel Tahap 1**, supaya migrasi tinggal impor. Penamaan field memakai snake_case, mengikuti standar database.

```jsonc
{
  "catalog_version": 1,
  "theme": {
    "app_name": "Makeup Live",
    "primary_color": "#C2185B",
    "logo_url": "/brand/logo.svg"
  },
  "categories": [
    { "code": "lipstick", "name": "Lipstik",   "sort_order": 1 },
    { "code": "blush",    "name": "Blush On",  "sort_order": 2 },
    { "code": "eyeshadow", "name": "Eyeshadow", "sort_order": 3 },
    { "code": "hair",     "name": "Cat Rambut","sort_order": 4 }
  ],
  "brands": [
    { "code": "lumora", "name": "Lumora", "logo_url": "/brand/lumora.svg" }
  ],
  "products": [
    {
      "code": "lumora-velvet-lip",
      "brand_code": "lumora",
      "category_code": "lipstick",
      "name": "Velvet Lip Cream",
      "price": 89000,
      "buy_url": "https://example.com/p/velvet-lip",
      "shades": [
        {
          "code": "ruby-03",
          "name": "Ruby 03",
          "hex": "#9B1B30",
          "opacity": 0.85,
          "finish": "matte",        // matte | satin | glossy | shimmer
          "swatch_url": null
        }
      ]
    }
  ]
}
```

Calon tabel Tahap 1 (singular, snake_case): `brand`, `category`, `product`, `shade`, ditambah `tenant_id` di `brand`. Tabel lain menyusul bila diperlukan.

---

## 5. Pilihan platform: web vs native

| Pertimbangan | Web | Native |
|---|---|---|
| Hambatan bagi konsumen | Klik link → izin kamera → coba | Harus install app |
| Penempatan | Halaman produk, bio IG/TikTok, QR kemasan/booth | Hanya pengguna app |
| Biaya untuk brand | Rendah (tempel script/link) | Tinggi (bikin dan rawat app) |
| Kualitas render | Bagus untuk lipstik, blush, liner, rambut gelap | Lebih bagus, terutama foundation |
| Rilis update | Instan | Lewat review store |

**Keputusan:** web dulu (D2 ✅). Engine ditulis sekali, lalu dibungkus menjadi APK lewat builder Bagdja.

### 5.1 APK lewat builder Bagdja (D10)

APK Makeup Live dibuat dengan **`bagdja-twa-builder`** yang sudah ada, bukan builder baru. Makeup Live menjadi caller baru, sejajar dengan Bookpedia.

| Shell | Status builder | Cocok untuk Makeup Live? |
|---|---|---|
| **TWA** | Sudah jalan (Phase 1–5) | Ya. TWA = Chrome, sehingga kamera (`getUserMedia`), WebGL, dan WASM MediaPipe berjalan sama seperti di web. Syarat: `/.well-known/assetlinks.json` di `makeup-live.bagdja.com`. Tidak bisa offline |
| **Capacitor** | Disetujui, belum dibangun (Phase 7, ditunda) | Ya, dan lebih baik: bundle web + model MediaPipe ikut di APK (bisa offline, buka lebih cepat), dan nanti bisa iOS. Syarat builder: izin `CAMERA` di AndroidManifest (iOS: `NSCameraUsageDescription`) bisa diatur lewat payload |

**Urutan:** APK pertama memakai **TWA** (tanpa menunggu siapa pun). Pindah ke **Capacitor** begitu Phase 7 builder selesai.

Catatan:
- Tahap 0 tidak punya backend, jadi build dipicu manual (Swagger builder atau skrip) dengan payload statis: `app_name`, `package_id` (mis. `com.bagdja.makeuplive`), ikon, warna tema, URL target.
- Tahap 1 (multi-tenant): satu APK per brand (white-label). Dashboard brand memicu build lewat builder, seperti pola Bookpedia per platform.
- Kebutuhan baru di builder (dukungan izin kamera di payload Capacitor) **dicatat ke plan builder**, bukan ditambahkan sebagai logika khusus makeup di builder (prinsip core service tanpa logika App).

---

## 6. Risiko dan tantangan

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Warna di layar beda dengan produk asli | Brand dirugikan, kepercayaan turun | Kalibrasi per shade terhadap foto swatch asli. Label "hasil bisa berbeda" |
| Kulit sawo matang / gelap | Efek tampak salah atau "menempel" | Uji wajib pada beragam warna kulit. Blend adaptif terhadap luminance kulit |
| Pencahayaan ruangan | Lipstik terlihat seperti stiker | Estimasi cahaya wajah, modulasi intensitas dan highlight |
| Rambut hitam → warna terang | Terlihat seperti "dicat digital" | POC fokus warna gelap–medium. Warna terang diberi label eksperimen |
| HP low-end | fps turun, panas | Resolusi adaptif, segmentasi rambut hanya saat kategori rambut aktif, model `float16` |
| Safari iOS | Quirk kamera dan WebGL | Uji iPhone sejak POC. Wajib HTTPS, `playsinline` |
| Oklusi (tangan, tertawa lebar) | Efek bocor | Sembunyikan efek bila confidence landmark rendah |
| Merek dagang | Masalah hukum | Prinsip 6: label "Demo / Showcase" + disclaimer tidak berafiliasi, data dari listing publik |

---

## 7. Privasi

- Frame kamera hanya diproses di memori perangkat dan **tidak dikirim ke server mana pun**.
- Snapshot disimpan langsung ke perangkat pengguna (unduh/share sheet), bukan ke server.
- Tahap 1: statistik hanya berupa event anonim (shade dicoba, klik beli), **tanpa gambar wajah**.
- Halaman berisi pernyataan privasi singkat sebelum meminta izin kamera.

---

## 8. Ukuran keberhasilan POC

1. Lipstik dan blush dinilai "terlihat nyata" oleh minimal 5 orang dengan warna kulit berbeda.
2. ≥ 24 fps di HP Android kelas menengah (±3 juta) dan iPhone 11 ke atas.
3. Demo untuk brand baru bisa disiapkan ≤ 60 menit hanya dengan mengubah JSON dan aset.
4. Minimal satu prospek brand melihat demo dan memberi tanggapan.

---

## 9. Keputusan

| ID | Keputusan | Status |
|---|---|---|
| D1 | Target pembeli: brand kosmetik (B2B), pengguna akhir anonim | ✅ 7 Des 2026 |
| D2 | Web dulu, APK menyusul lewat builder | ✅ 7 Des 2026 |
| D3 | Bertahap: POC JSON statis → multi-tenant saat ada pemicu (§1.2) | ✅ 7 Des 2026 |
| D4 | POC dari sisi pengguna akhir: pilih kategori → brand → shade, langsung apply | ✅ 7 Des 2026 |
| D5 | Kategori POC: lipstik, blush, **eyeshadow**, cat rambut (eyeliner ditunda) | ✅ 7 Des 2026, direvisi 9 Des 2026 sesuai tanggapan klien |
| D6 | Brand lokal nyata boleh di halaman publik dengan label "Demo / Showcase" + disclaimer tidak berafiliasi | ✅ 7 Des 2026, direvisi 9 Des 2026 |
| D7 | Nama produk: **Makeup Live** (sama dengan domain). Warna dan logo dirancang saat Fase 3, bukan emas-hitam Bagdja | ✅ 7 Des 2026 |
| D8 | Domain: `makeup-live.bagdja.com` (DNS diatur user) | ✅ 7 Des 2026 |
| D9 | Stack: React + TS (Vite), Zustand, MediaPipe Tasks Vision, WebGL | ✅ 7 Des 2026, install paket npm disetujui |
| D10 | APK lewat `bagdja-twa-builder`: TWA dulu, Capacitor setelah Phase 7 builder (§5.1) | ✅ 7 Des 2026 |
| D11 | Hairstyle masuk POC: bentuk wajah dari landmark (tanpa model/dataset tambahan) → rekomendasi gaya rambut; overlay 2D bila waktu cukup | ✅ 9 Des 2026 |
| D12 | Katalog disusun manual dari listing publik (Watsons, Female Daily, toko resmi); Kaggle tidak punya dataset shade brand Indonesia | ✅ 9 Des 2026 |
