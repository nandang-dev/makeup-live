// Kamus sumber (Bahasa Indonesia). Bahasa lain wajib punya semua kunci yang sama (dicek TypeScript).

/** Bentuk plural sesuai Intl.PluralRules; `other` wajib. */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | Plural;

export const id = {
  'meta.description':
    'Demo / showcase virtual try-on makeup: coba lipstik, blush, eyeshadow, pensil alis, dan warna rambut langsung dari kamera.',
  'app.demoBadge': 'Demo / Showcase',
  'lang.label': 'Bahasa',

  'intro.tagline': 'Coba lipstik, blush, eyeshadow, pensil alis, dan warna rambut langsung di wajah Anda.',
  'intro.privacy': 'Video kamera diproses langsung di perangkat ini dan',
  'intro.privacyStrong': 'tidak dikirim ke server mana pun',
  'intro.start': 'Mulai kamera',
  'intro.disclaimer':
    'Merek dan produk yang ditampilkan milik pemiliknya masing-masing; aplikasi ini tidak berafiliasi dengan mereka. Warna dan harga adalah perkiraan.',

  'device.https': 'Kamera hanya bisa dipakai lewat HTTPS.',
  'device.noCamera': 'Browser ini tidak mendukung akses kamera. Coba Chrome atau Safari terbaru.',
  'device.noWebgl2': 'Browser ini belum mendukung WebGL2. Coba Chrome atau Safari versi terbaru.',

  'boot.loadingCatalog': 'Memuat katalog',
  'boot.catalogBroken': 'Katalog produk rusak.',
  'boot.catalogNetwork': 'Gagal mengunduh katalog. Periksa koneksi internet, lalu coba lagi.',
  'boot.catalogNotFound': 'Katalog "{name}" tidak ditemukan.',
  'boot.catalogHttp': 'Gagal mengunduh katalog (HTTP {status}).',
  'boot.reload': 'Muat ulang',

  'loading.progress': 'Progres pemuatan',
  'loading.download': 'Mengunduh mesin AI',
  'loading.downloadHint': '±18 MB pada kunjungan pertama, berikutnya dari cache',
  'loading.init': 'Menyiapkan mesin',
  'loading.initHint': 'Mengaktifkan pemrosesan wajah di perangkat ini',
  'loading.camera': 'Menyalakan kamera',
  'loading.cameraHint': 'Izinkan akses kamera bila diminta',

  'camera.denied': 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, lalu muat ulang.',
  'camera.notFound': 'Kamera tidak ditemukan di perangkat ini.',
  'camera.busy': 'Kamera sedang dipakai aplikasi lain.',
  'camera.network': 'Gagal mengunduh mesin AI. Periksa koneksi internet, lalu coba lagi.',
  'camera.generic': 'Kamera gagal dimulai: {message}',
  'camera.retry': 'Coba lagi',

  'actions.compare': 'Tahan untuk bandingkan',
  'actions.compareBadge': 'Tanpa makeup',
  'actions.clearAll': 'Hapus semua efek',
  'actions.background': 'Latar belakang',
  'actions.backgroundCurrent': 'Latar belakang: {name}',
  'actions.photo': 'Ambil foto',
  'actions.photoSaving': 'Menyimpan foto',
  'actions.photoSaved': 'Foto tersimpan',
  'actions.photoFailed': 'Foto gagal diambil',
  'actions.backgroundFailed': 'Latar belakang gagal dimuat',

  'bg.none': 'Latar asli',
  'bg.blur': 'Buram',
  'bg.studio': 'Studio',
  'bg.blush': 'Blush',
  'bg.sunset': 'Senja',
  'bg.sage': 'Sage',

  'tabs.label': 'Kategori',
  'tabs.hairstyle': 'Gaya Rambut',
  'category.lipstick': 'Lipstik',
  'category.blush': 'Blush On',
  'category.eyeshadow': 'Eyeshadow',
  'category.eyebrow': 'Pensil Alis',
  'category.hair': 'Cat Rambut',

  'panel.disclaimer':
    'Demo / Showcase · Merek dan produk milik pemiliknya masing-masing; aplikasi ini tidak berafiliasi. Warna dan harga adalah perkiraan, cek di toko resmi. Video diproses di perangkat Anda dan tidak dikirim ke server.',
  'hairLoad.preparing': 'Menyiapkan model rambut…',
  'hairLoad.loading': 'Memuat model rambut {pct}%',
  'hairLoad.error': 'Model rambut gagal dimuat. Pilih warna lagi untuk mencoba ulang.',

  'product.searchLabel': 'Cari {category}',
  'product.searchPlaceholder': 'Cari {category}, brand, atau warna',
  'product.empty': 'Belum ada produk untuk kategori ini.',
  'product.noMatch': 'Tidak ada produk yang cocok dengan “{query}”.',
  'product.trying': 'Dicoba',
  'product.remove': 'Lepas',
  'product.colors': { other: '{n} warna' },
  'product.back': 'Semua {category}',
  'product.buy': 'Beli',
  'product.pickColor': 'Pilih warna',
  'product.noEffect': 'Tanpa efek',
  'product.autoDescription': {
    other:
      '{category} {finishes} dari {brand} dengan {n} pilihan warna. Coba warnanya langsung di kamera, lalu cek warna aslinya di toko resmi.',
  },
  'adjust.intensity': 'Intensitas',
  'adjust.area.lipstick': 'Garis bibir',
  'adjust.area.blush': 'Area',
  'adjust.area.eyeshadow': 'Tinggi',
  'adjust.area.eyebrow': 'Ketebalan',
  'adjust.percent': '{pct}%',
  'adjust.reset': 'Atur ulang',
  'finish.matte': 'Matte',
  'finish.satin': 'Satin',
  'finish.glossy': 'Glossy',
  'finish.shimmer': 'Shimmer',

  'hair.views': 'Gaya rambut',
  'hair.viewTry': 'Coba Gaya',
  'hair.viewAnalyze': 'Analisis Wajah',
  'scan.start': 'Analisis bentuk wajah',
  'scan.hint': 'Rekomendasi gaya rambut',
  'scan.lookStraight': 'Lihat lurus ke kamera, jangan menoleh…',
  'scan.cancel': 'Batal',
  'scan.yourShape': 'Bentuk wajah Anda',
  'scan.redo': 'Ulangi',
  'scan.suitable': 'Gaya rambut yang cocok',
  'scan.avoid': 'Hindari:',
  'scan.try': 'Coba',
  'scan.metrics': 'P/L {length} · dahi {forehead} · rahang {jaw} · dagu {chin}°',

  'hair3d.original': 'Rambut asli',
  'hair3d.loading': 'Memuat',
  'hair3d.color': 'Warna: {name}.',
  'hair3d.naturalBlack': 'hitam alami',
  'hair3d.changeInDye': 'Ganti di Cat Rambut',
  'hair3d.pickInDye': 'Pilih warna di Cat Rambut',
  'hair3d.error': 'Model rambut gagal dimuat. Coba lagi.',
  'hair3d.credit': 'Model rambut:',
  'hair3d.creditBy': 'oleh {author} ({license}).',
  'hair3d.source': 'sumber',
  'length.short': 'Pendek',
  'length.medium': 'Sedang',
  'length.long': 'Panjang',
  'hair2d.title': 'Coba gaya rambut',
  'hair2d.noAssets': 'Belum ada aset gaya rambut. Tambahkan lewat alat ?tool=hair.',
  'hair2d.match': '★ Cocok',
  'hair2d.preview': 'Pratinjau 2D: rambut asli yang lebih panjang dari gaya ini tetap terlihat. Sumber foto: {source}',
  'hair2d.noSource': 'tidak dicantumkan',

  'debug.landmarks': 'Titik wajah',
  'debug.hairEvery': 'Rambut tiap',
  'debug.frame': 'frame',
  'stats.face': 'wajah',
  'stats.hair': 'rambut',
  'stats.noFace': 'wajah tidak terdeteksi',
} satisfies Record<string, Message>;

export type MessageKey = keyof typeof id;
export type Messages = Record<MessageKey, Message>;
