// Muat aset overlay (SVG/PNG) lalu rasterisasi ke canvas berukuran tetap.
// Canvas, bukan <img> SVG langsung: beberapa browser (Safari) tidak konsisten mengunggah SVG ke tekstur WebGL.

const cache = new Map<string, Promise<HTMLCanvasElement>>();

/** Lebar raster; tinggi mengikuti rasio aset. Cukup tajam untuk wajah selebar layar HP. */
const RASTER_WIDTH = 1000;

export function loadOverlayImage(src: string): Promise<HTMLCanvasElement> {
  let p = cache.get(src);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      await img.decode();
      const w = img.naturalWidth || RASTER_WIDTH;
      const h = img.naturalHeight || RASTER_WIDTH;
      const canvas = document.createElement('canvas');
      canvas.width = RASTER_WIDTH;
      canvas.height = Math.round((RASTER_WIDTH * h) / w);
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
