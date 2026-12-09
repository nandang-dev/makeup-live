# Makeup Live — Katalog demo (brand lokal nyata)

> **Status:** 9 Des 2026, versi pertama (Fase 4). File: `makeup-live-web/apps/web/public/catalogs/demo.json` (katalog bawaan, dibuka tanpa `?catalog=`).
>
> Dasar keputusan: D6 (brand nyata boleh publik dengan label "Demo / Showcase" + disclaimer) dan D12 (katalog disusun manual dari listing publik; Kaggle tidak punya dataset shade brand Indonesia).

## Isi

| Brand | Kategori | Produk | Shade |
|---|---|---|---|
| Wardah | Lipstik | Exclusive Matte Lip Cream | 12 |
| Wardah | Blush | Colorfit Cream Blush | 6 |
| Wardah | Eyeshadow | EyeXpert Eyeshadow Classic, EyeXpert Eyeshadow Passionate, Colorfit Quad Eye Palette | 3 + 3 + 3 |
| Make Over | Lipstik | Powerstay Transferproof Matte Lip Cream | 4 |
| Make Over | Blush | Blush On Single | 4 |
| Make Over | Eyeshadow | Trivia Eye Shadow | 5 |
| Emina | Lipstik | Creamatte | 8 |
| Emina | Blush | Cheeklit Cream Blush | 3 |
| Miranda | Cat rambut | Hair Color | 5 |

Total: 4 brand, 11 produk, 56 shade.

## Apa yang nyata dan apa yang perkiraan

| Data | Status |
|---|---|
| Nama brand, produk, nama/kode shade | **Nyata**, dari listing publik (sumber di bawah) |
| Warna hex | **Perkiraan** dari nama shade dan deskripsi ulasan. Belum dikalibrasi dari foto swatch |
| Harga | Hanya diisi bila ada sumber: Wardah Exclusive Matte Lip Cream Rp66.500 (Female Daily, Feb 2026), Make Over Blush On Single Rp110.000 (Watsons). Sisanya `null` (tidak ditampilkan), bukan dikarang |
| Tombol Beli | Halaman produk Watsons Indonesia bila ditemukan; Emina belum ada link Indonesia → tombol disembunyikan |
| Palet eyeshadow | Satu palet diwakili **warna dominannya** (engine memakai satu warna per kategori). Nama produk diberi akhiran "(warna dominan)" |

Shade yang namanya tidak menggambarkan warna (mis. Make Over B02 Lucky, B07 Amplify; Emina 10 Star Fish, 11 Amaze Balls) **sengaja tidak dimasukkan** supaya tidak menebak warna tanpa dasar. Bisa ditambah setelah ada foto swatch.

Disclaimer di aplikasi: "Merek dan produk milik pemiliknya masing-masing; aplikasi ini tidak berafiliasi. Warna dan harga adalah perkiraan, cek di toko resmi."

## Kalibrasi warna (menyusul)

1. Ambil foto swatch resmi (halaman produk atau foto sendiri di cahaya siang).
2. Ambil warna rata-rata area swatch (bukan piksel tunggal) → hex.
3. Ganti `hex` di `demo.json`; uji di HP: bandingkan hasil try-on dengan swatch di layar sebelah.
4. Bila sudah dikalibrasi, catat di tabel di atas (kolom status → "dikalibrasi").

## Sumber

- Wardah Exclusive Matte Lip Cream: [Female Daily](https://reviews.femaledaily.com/products/lips/lipstick/wardah/exclusive-matte-lip-cream-22-rouge-velvet), [Medcom](https://www.medcom.id/gaya/beauty/yKXeEDDN-shade-lipstik-wardah-yang-auto-masuk-di-banyak-skin-tone-pantesan-viral-terus), [Watsons ID 29](https://www.watsons.co.id/en/wardah-matte-lip-cream-29-blushin-it-4g/p/BP_46509)
- Wardah Colorfit Cream Blush: [Watsons ID 03](https://www.watsons.co.id/en/wardah-cream-blush-on-macaroon-colorfit-melt-to-pop-cream-blush-03-summer-peach-3g/p/BP_24426), [Female Daily 04](https://reviews.femaledaily.com/products/blush/cream/wardah/colorfit-cream-blush-04-ethereal-rose)
- Wardah EyeXpert: [Watsons ID Classic](https://www.watsons.co.id/en/wardah-eyexpert-eyeshadow-classic/p/BP_67478), [Watsons ID Passionate](https://www.watsons.co.id/en/wardah-eyexpert-eyeshadow-passionate/p/BP_67479), deskripsi warna dari [my-best](https://id.my-best.com/136788)
- Wardah Colorfit Quad Eye Palette: [Watsons ID 03](https://www.watsons.co.id/en/wardah-colorfit-quad-eye-palette-03-sunlit-blaze/p/BP_29903), [Female Daily 01](https://reviews.femaledaily.com/products/eyes/eye-shadow-palette/wardah/colorfit-quad-eye-palette-01-brunette-dawn-1)
- Make Over Powerstay Transferproof Matte Lip Cream: [Female Daily](https://reviews.femaledaily.com/products/lips/lip-stain-tint/make-over/transferproof-matte-lip-cream?page=1), [Watsons ID P18](https://www.watsons.co.id/en/make-over-powerstay-transferproof-matte-lip-cream-p18-make-over-pink-4.5g/p/BP_44196), [Watsons ID P19](https://www.watsons.co.id/en/make-over-powerstay-transferproof-matte-lip-cream-p19-plum-red-4.5g/p/BP_44197)
- Make Over Blush On Single: [Watsons ID 10](https://www.watsons.co.id/en/make-over-blush-on-single-10-passion-pink-6g/p/BP_68424), [Watsons ID 07](https://www.watsons.co.id/en/make-over-blush-on-single-07-scarlet-sheen-6g/p/BP_64715)
- Make Over Trivia Eye Shadow: [Watsons ID Natural Nude](https://www.watsons.co.id/en/make-over-trivia-eye-shadow-natural-nude-6g/p/BP_64925), [Watsons ID Emperor Brown](https://www.watsons.co.id/en/make-over-trivia-eye-shadow-emperor-brown-6g/p/BP_64744)
- Emina Creamatte: [Popbela](https://www.popbela.com/beauty/make-up/emina-creamatte-terbaru-00-d4tg7-m4n8zm), [Watsons MY PC11](https://www.watsons.com.my/emina-creamatte-pc11-peach-a-boo/p/BP_1008794), [Watsons MY OR21](https://watsons.com.my/creamatte-or21-pomelova/p/BP_1008778)
- Emina Cheeklit Cream Blush: [Female Daily](https://reviews.femaledaily.com/products/blush/cream/emina/cheeklit-cream-blush), [Popbela](https://www.popbela.com/beauty/make-up/cream-blush-terbaru-emina-00-d4tg7-3sbcwx)
- Miranda Hair Color: [Watsons ID MC-16](https://www.watsons.co.id/en/miranda-hair-color-mc-16-ash-blonde/p/BP_18541), [Zalora blog](https://www.zalora.co.id/blog/kecantikan/beauty-recommendation/daftar-warna-cat-rambut-miranda-bikin-tampil-beda/). Kode Maroon Burgundy berbeda antar sumber, jadi ditulis tanpa kode.

## Demo untuk prospek baru

1. Salin `fiktif.json` (template) atau `demo.json` → `public/catalogs/<nama-prospek>.json` (nama: huruf kecil, angka, `-`).
2. Ganti `theme` (nama app, warna utama, logo di `public/brand/`), `brands`, `products`.
3. `npm test` → test memvalidasi semua katalog; pesan error menyebut path yang salah.
4. Deploy, lalu buka `https://makeup-live.bagdja.com/?catalog=<nama-prospek>` (otomatis `noindex`).
