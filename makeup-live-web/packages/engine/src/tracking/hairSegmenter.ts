import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import type { Delegate } from '../types';
import { fetchBytes } from '../net';
import { ASSET_SIZE, withDelegate, type VisionAssets } from './vision';

export interface HairMask {
  width: number;
  height: number;
  /** Peluang rambut 0..255 per piksel, baris dari atas. Buffer dipakai ulang antar panggilan. */
  data: Uint8Array;
}

/** Segmentasi rambut (model MediaPipe hair_segmenter, ±0,8 MB). Hanya dibuat saat kategori rambut aktif. */
export class HairSegmenter {
  private buf = new Uint8Array(0);

  private constructor(private readonly seg: ImageSegmenter, readonly delegate: Delegate) {}

  static async create(assets: VisionAssets, onProgress?: (fraction: number) => void): Promise<HairSegmenter> {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const model = await fetchBytes(`${assets.base}hair_segmenter.tflite`, ASSET_SIZE.hairModel, onProgress);
    const { task, delegate } = await withDelegate((d) =>
      ImageSegmenter.createFromOptions(assets.fileset, {
        baseOptions: { modelAssetBuffer: model, delegate: d },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      }),
    );
    return new HairSegmenter(task, delegate);
  }

  /** `tMs` harus naik monoton. Mengembalikan null bila model tidak menghasilkan mask. */
  segment(video: HTMLVideoElement, tMs: number): HairMask | null {
    let out: HairMask | null = null;
    // Mask hanya valid di dalam callback; salin ke buffer milik kita sebelum keluar.
    this.seg.segmentForVideo(video, tMs, (result) => {
      const masks = result.confidenceMasks;
      // Model rambut: indeks 0 = latar, 1 = rambut.
      const mask = masks?.[masks.length > 1 ? 1 : 0];
      if (!mask) return;
      const src = mask.getAsFloat32Array();
      if (this.buf.length !== src.length) this.buf = new Uint8Array(src.length);
      for (let i = 0; i < src.length; i++) this.buf[i] = src[i]! * 255;
      out = { width: mask.width, height: mask.height, data: this.buf };
    });
    return out;
  }

  close(): void {
    this.seg.close();
  }
}
