// Estimasi cahaya: rata-rata luminans (linear) area bibir dan rambut dari salinan kecil frame kamera.
// Dipakai shader sebagai acuan supaya warna baru mempertahankan terang-gelap asli (tidak terlihat seperti stiker).
import { SRGB8_TO_LINEAR, luminance } from './color';
import type { HairMask } from './tracking/hairSegmenter';
import { isOnLips, ringBounds, LIP_OUTER } from './masks/lips';

const SAMPLE_WIDTH = 128;
/** Bobot rata-rata bergerak: 0..1, makin kecil makin stabil. */
const EMA = 0.3;

export class LightSampler {
  private readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  private readonly ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  lipLum = 0.08;
  hairLum = 0.03;

  constructor() {
    this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D tidak tersedia');
    this.ctx = ctx as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  }

  /** `face` dalam piksel video; `hair` boleh null. */
  update(video: HTMLVideoElement, face: Float32Array | null, hair: HairMask | null): void {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const w = SAMPLE_WIDTH;
    const h = Math.max(1, Math.round((SAMPLE_WIDTH * vh) / vw));
    if (w !== this.w || h !== this.h) {
      this.canvas.width = this.w = w;
      this.canvas.height = this.h = h;
    }
    this.ctx.drawImage(video, 0, 0, w, h);
    const px = this.ctx.getImageData(0, 0, w, h).data;
    const sx = vw / w;
    const sy = vh / h;
    const lumAt = (x: number, y: number): number => {
      const o = (y * w + x) * 4;
      return luminance(SRGB8_TO_LINEAR[px[o]!]!, SRGB8_TO_LINEAR[px[o + 1]!]!, SRGB8_TO_LINEAR[px[o + 2]!]!);
    };

    if (face) {
      const b = ringBounds(face, LIP_OUTER);
      let sum = 0;
      let n = 0;
      const x0 = Math.max(0, Math.floor(b.minX / sx));
      const x1 = Math.min(w - 1, Math.ceil(b.maxX / sx));
      const y0 = Math.max(0, Math.floor(b.minY / sy));
      const y1 = Math.min(h - 1, Math.ceil(b.maxY / sy));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!isOnLips(face, (x + 0.5) * sx, (y + 0.5) * sy)) continue;
          sum += lumAt(x, y);
          n++;
        }
      }
      if (n >= 4) this.lipLum += EMA * (sum / n - this.lipLum);
    }

    if (hair) {
      let sum = 0;
      let n = 0;
      const mx = hair.width / w;
      const my = hair.height / h;
      for (let y = 0; y < h; y++) {
        const row = Math.min(hair.height - 1, Math.floor((y + 0.5) * my)) * hair.width;
        for (let x = 0; x < w; x++) {
          if (hair.data[row + Math.min(hair.width - 1, Math.floor((x + 0.5) * mx))]! < 180) continue;
          sum += lumAt(x, y);
          n++;
        }
      }
      if (n >= 16) this.hairLum += EMA * (sum / n - this.hairLum);
    }
  }
}
