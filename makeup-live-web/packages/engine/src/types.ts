/**
 * Hasil akhir permukaan produk.
 * - Lipstik: keempatnya.
 * - Eyeshadow: `matte` / `shimmer` (lainnya dirender seperti `satin`, sedikit kilau).
 * - Blush & rambut: selalu dirender matte.
 */
export type Finish = 'matte' | 'satin' | 'glossy' | 'shimmer';

/** Kategori efek yang dikenal engine. Urutan tumpukan tetap: rambut → blush → eyeshadow → alis → lipstik. */
export type EffectCategory = 'lipstick' | 'blush' | 'eyeshadow' | 'eyebrow' | 'hair';

/** Parameter render satu efek. Engine tidak tahu brand/produk; hanya warna dan cara mengecatnya. */
export interface EffectParams {
  /** Warna sRGB `#RRGGBB`. */
  hex: string;
  /** 0..1, seberapa kuat warna menutupi aslinya. */
  opacity: number;
  finish: Finish;
  /**
   * Luas area yang diwarnai; 1 = bawaan, <1 lebih sempit/tipis, >1 lebih luas/tebal (disarankan 0,5..1,5).
   * Arti per kategori: blush = ukuran pipi, eyeshadow = tinggi ke arah alis, lipstik = garis bibir
   * (sedikit di dalam/luar kontur), alis = ketebalan. Rambut mengabaikannya.
   */
  area?: number;
}

export type Delegate = 'GPU' | 'CPU';

export interface EngineStats {
  /** Frame yang dirender per detik. */
  fps: number;
  /** Rata-rata waktu deteksi wajah per frame (ms). */
  faceMs: number;
  /** Rata-rata waktu segmentasi rambut per frame yang disegmentasi (ms); 0 bila nonaktif. */
  hairMs: number;
  faceDelegate: Delegate;
  hairDelegate: Delegate | null;
  faceFound: boolean;
  width: number;
  height: number;
}

/**
 * Tahap pemuatan untuk layar loading.
 * - `download`: unduh wasm + model wajah (progress 0..1)
 * - `init`: menyiapkan mesin (compile wasm, GPU)
 * - `camera`: menunggu izin & kamera menyala
 * - `ready`: frame pertama sudah tampil
 * - `hair-*`: model rambut, dimuat saat efek rambut pertama kali dipakai
 */
export type LoadEvent =
  | { stage: 'download'; progress: number }
  | { stage: 'init' }
  | { stage: 'camera' }
  | { stage: 'ready' }
  | { stage: 'hair-download'; progress: number }
  | { stage: 'hair-init' }
  | { stage: 'hair-ready' }
  | { stage: 'hair-error'; message: string };
