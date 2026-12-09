# Makeup Live — Aset overlay gaya rambut (dari foto/dataset Kaggle)

> **Status:** 9 Des 2026. Fitur hijab **dicabut** (dinilai salah arah). Diganti **coba gaya rambut**: overlay 2D real-time (cara 1) dengan aset yang diekstrak otomatis dari foto, misalnya dataset Kaggle. Mesin: `packages/engine/src/overlay.ts` (penempatan) + `packages/engine/src/hairExtract.ts` (ekstraksi). Belum ada aset terpasang; daftar kosong sampai `public/overlays/hair/manifest.json` diisi.
>
> Opsi AI generatif via NVIDIA (Qwen-Image-Edit) tetap ditunda: butuh proxy backend, foto wajah keluar dari perangkat (perlu persetujuan, UU PDP), dan tidak real-time.

## Alur

```
foto model (Kaggle) ──► alat ?tool=hair (browser)
                         ├─ Face Landmarker → 4 titik jangkar (dahi 10, dagu 152, tepi 234/454)
                         ├─ Hair Segmenter  → alpha rambut (smoothstep 0,35–0,65)
                         ├─ wajah bawah (alis→dagu) dikosongkan
                         └─ potong + margin → PNG transparan + entri manifest
                                   │
                                   ▼
            apps/web/public/overlays/hair/<kode>.png + manifest.json
                                   │
                                   ▼
   tab Bentuk Wajah → "Coba gaya rambut" (★ Cocok sesuai bentuk wajah) / tombol "Coba" di kartu rekomendasi
```

Tiap frame, engine mencocokkan 4 titik jangkar aset ke landmark wajah pengguna (affine least-squares), jadi rambut ikut bergeser, berskala, miring, dan menyempit saat menoleh. Warna asli foto dipakai (tanpa tint).

## Membuat aset

1. Unduh dataset (lihat bagian lisensi), pilih foto: **wajah lurus ke kamera**, rambut terlihat utuh, latar tidak serupa warna rambut, satu orang.
2. Buka `https://<host>/?tool=hair` (alat internal, `noindex`, foto tidak keluar dari browser).
3. Isi **Sumber & lisensi** (mis. `Kaggle: <pemilik>/<dataset> — CC0`). Wajib; ikut tersimpan per aset.
4. Pilih foto (boleh banyak). Foto ditolak otomatis bila wajah menoleh, terlalu kecil, atau rambut tidak terdeteksi. Pratinjau menampilkan 4 titik jangkar (titik biru) untuk dicek.
5. Per aset isi **kode** (huruf kecil/angka/`-`), **nama**, dan **tag** gaya. Tag menghubungkan aset ke rekomendasi bentuk wajah: `long-layers`, `bob`, `curtain-bangs`, `pixie`, `side-bangs`, `lob`, `waves`, `shag`, `bangs`.
6. Unduh → taruh semua PNG + `manifest.json` di `makeup-live-web/apps/web/public/overlays/hair/`. Manifest hasil unduhan sudah menggabungkan gaya lama.
7. `npm test`: tes memeriksa manifest valid penuh, berkas ada, sumber terisi, tag dikenal.

Format manifest:

```json
{
  "styles": [
    {
      "code": "bob-1",
      "name": "Bob sebahu",
      "tags": ["bob"],
      "src": "/overlays/hair/bob-1.png",
      "anchors": { "forehead": [212, 96], "chin": [214, 402], "right": [110, 250], "left": [318, 252] },
      "source": "Kaggle: <pemilik>/<dataset> — CC0"
    }
  ]
}
```

Titik jangkar dalam piksel PNG (gambar dirender pada ukuran aslinya).

## Lisensi dataset (wajib dicek sebelum dipakai di demo publik)

- Banyak dataset wajah/rambut di Kaggle turunan **CelebA / FFHQ / scraping web** → umumnya **non-komersial** atau foto orang nyata tanpa izin model. Untuk demo publik ke klien, pilih dataset berlisensi **CC0 / CC BY** atau foto stok berlisensi komersial.
- Wajah orang di foto **tidak ikut** ke aset (wajah bawah dikosongkan), tapi dahi/telinga bisa ikut. Tetap perlakukan sebagai data pribadi.
- Kolom `source` di manifest = jejak audit; jangan dikosongkan.

## Keterbatasan teknik 2D

- **Rambut asli pengguna tetap terlihat** di luar aset (mis. mencoba bob saat berambut panjang). Mitigasi demo: pengguna mengikat rambut / pilih gaya lebih panjang. Solusi sebenarnya (menghapus rambut asli) butuh inpainting, di luar POC.
- Menoleh jauh (> ±30°) terlihat seperti stiker; aset hanya tampak depan.
- Kualitas tepi bergantung pada segmentasi; latar yang mirip warna rambut ikut terpotong.
- Bentuk kepala model dan pengguna berbeda → bagian atas bisa sedikit melayang/menekan; affine 4 titik menyebar galat secara rata.
