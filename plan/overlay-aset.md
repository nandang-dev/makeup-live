# Makeup Live — Spesifikasi aset overlay (hijab & gaya rambut)

> **Status:** 9 Des 2026. Mesin overlay 2D sudah jadi (`packages/engine/src/overlay.ts`). Aset yang terpasang sekarang **placeholder** buatan sendiri (`apps/web/public/overlays/hijab-*.svg`), cukup untuk menguji mekanisme, belum untuk demo final.
>
> Keputusan: overlay 2D real-time di browser (cara 1). Opsi AI generatif via NVIDIA (Qwen-Image-Edit) ditunda: butuh proxy backend, foto wajah keluar dari perangkat (perlu persetujuan, UU PDP), dan tidak real-time.

## Cara kerja singkat

Setiap aset punya **4 titik jangkar** di gambarnya: dahi, dagu, tepi wajah kanan, dan tepi wajah kiri. Tiap frame, engine mencocokkan keempat titik itu ke landmark wajah (10, 152, 234, 454) dengan transformasi affine, lalu menggambar aset di atas video. Hasilnya overlay ikut bergeser, membesar, miring, dan menyempit saat kepala menoleh.

Aset **grayscale** diwarnai di GPU: **abu 50% (#808080) = warna yang dipilih persis**, lebih terang = sorotan, lebih gelap = lipatan/bayangan. Satu aset = semua warna.

## Spesifikasi file

| Hal | Ketentuan |
|---|---|
| Format | PNG 32-bit (transparan) atau SVG |
| Kanvas | **1000 × 1300 px**, potret |
| Sudut pandang | Tampak depan lurus, kepala tegak, simetris |
| Warna | **Grayscale**. Warna dasar kain = #808080; sorotan sampai ±#B0B0B0, bayangan sampai ±#404040 |
| Lubang wajah | Transparan penuh. Tepi lubang sedikit lembut (feather 2–4 px) |
| Latar di luar hijab/rambut | Transparan penuh |
| Bahu | Sampai tepi bawah kanvas (y = 1300) supaya tidak "terpotong" di tengah layar |

### Titik jangkar (wajib sama untuk semua aset)

| Jangkar | Posisi di kanvas | Di wajah |
|---|---|---|
| Dahi | (500, 330) | titik tengah dahi atas, sedikit di bawah garis rambut |
| Dagu | (500, 800) | ujung dagu |
| Tepi kanan | (300, 560) | tepi wajah sejajar tulang pipi (dekat telinga), sisi kiri gambar |
| Tepi kiri | (700, 560) | sama, sisi kanan gambar |

Lubang wajah placeholder: elips kira-kira x 328–672, y 345–812 (menutup telinga dan garis rambut, membuka wajah). Pakai sebagai acuan; bentuk boleh disesuaikan gaya.

Cara praktis bagi desainer: pakai foto wajah tampak depan sebagai layer referensi, skalakan sampai keempat titik di atas tepat di dahi/dagu/tepi wajah, lalu gambar hijab di atasnya; hapus layer referensi sebelum ekspor.

## Daftar aset yang dibutuhkan

| Kode | Nama | Dipakai untuk rekomendasi |
|---|---|---|
| `pashmina` | Pashmina (loose/menjuntai) | oval, bulat, kotak, hati |
| `segi-empat` | Segi empat | oval, bulat (lilitan V) |
| `turban` | Turban | oval |
| `pashmina-volume` | Pashmina bervolume atas | bulat |
| `bergo` | Bergo/instan | umum |

Gaya rambut (menyusul, setelah hijab): `bob`, `long-layers`, `curtain-bangs`, `pixie`. Catatan: overlay rambut kurang meyakinkan bila rambut asli lebih panjang dari gaya yang dicoba (rambut asli tetap terlihat).

## Memasang aset baru

1. Simpan di `makeup-live-web/apps/web/public/overlays/hijab-<kode>.png` (atau `.svg`).
2. Tambah atau ubah entri di `apps/web/src/data/overlays.ts` (`HIJAB_STYLES`): `src`, `anchors` (biarkan standar bila mengikuti spesifikasi), `placeholder: false`.
3. Bila gaya ini muncul di rekomendasi, isi `overlay: '<kode>'` pada tip terkait di `apps/web/src/data/hairstyles.ts`.

## Keterbatasan teknik 2D

- Seluruh gambar ikut miring bersama kepala, termasuk bagian bahu.
- Menoleh jauh (> ±30°) terlihat seperti stiker karena tidak ada sisi samping hijab.
- Rambut yang keluar dari batas hijab (poni panjang, rambut tebal di pelipis) tetap terlihat.
