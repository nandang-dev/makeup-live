// Muat aset overlay (SVG/PNG) lalu rasterisasi ke canvas berukuran tetap.
// Canvas, bukan <img> SVG langsung: beberapa browser (Safari) tidak konsisten mengunggah SVG ke tekstur WebGL.

const cache = new Map<string, Promise<HTMLCanvasElement>>();

/** Ukuran cadangan bila gambar tidak punya ukuran intrinsik (SVG tanpa width/height). */
const FALLBACK_SIZE = 1000;

export function loadOverlayImage(src: string): Promise<HTMLCanvasElement> {
  let p = cache.get(src);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      await img.decode();
      // Ukuran asli dipertahankan: titik jangkar di manifest dinyatakan dalam piksel gambar ini.
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || FALLBACK_SIZE;
      canvas.height = img.naturalHeight || FALLBACK_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D tidak tersedia');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    })();
    // Gagal → jangan simpan di cache supaya bisa dicoba lagi.
    p.catch(() => cache.delete(src));
    cache.set(src, p);
  }
  return p;
}
