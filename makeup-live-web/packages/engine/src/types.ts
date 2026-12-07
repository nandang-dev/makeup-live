/** Hasil akhir permukaan produk. Fase 0 baru merender `matte`; finish lain menyusul di Fase 1. */
export type Finish = 'matte' | 'satin' | 'glossy' | 'shimmer';

/** Kategori efek yang dikenal engine. Fase 0: lipstik + rambut. */
export type EffectCategory = 'lipstick' | 'hair';

/** Parameter render satu efek. Engine tidak tahu brand/produk; hanya warna dan cara mengecatnya. */
export interface EffectParams {
  /** Warna sRGB `#RRGGBB`. */
  hex: string;
  /** 0..1, seberapa kuat warna menutupi aslinya. */
  opacity: number;
  finish: Finish;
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
