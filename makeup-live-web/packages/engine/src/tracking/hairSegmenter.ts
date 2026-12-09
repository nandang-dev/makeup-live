import type { ImageSegmenter, ImageSegmenterResult } from '@mediapipe/tasks-vision';
import type { Delegate } from '../types';
import { fetchBytes } from '../net';
import { ASSET_SIZE, withDelegate, type VisionAssets } from './vision';

export interface HairMask {
  width: number;
  height: number;
  /** Peluang kelas (rambut/orang) 0..255 per piksel, baris dari atas. Buffer dipakai ulang antar panggilan. */
  data: Uint8Array;
}

/**
 * Segmentasi satu kelas dari model MediaPipe: rambut (hair_segmenter, ±0,8 MB) atau orang
 * (selfie_segmenter, ±0,25 MB, untuk ganti latar). Hanya dibuat saat fiturnya dipakai.
 */
export class HairSegmenter {
  private buf = new Uint8Array(0);

  private constructor(private readonly seg: ImageSegmenter, readonly delegate: Delegate) {}

  /** `mode` IMAGE untuk foto diam (alat ekstraksi aset); VIDEO untuk kamera. */
  static async create(
    assets: VisionAssets,
    onProgress?: (fraction: number) => void,
    mode: 'VIDEO' | 'IMAGE' = 'VIDEO',
  ): Promise<HairSegmenter> {
    return HairSegmenter.load(assets, 'hair_segmenter.tflite', ASSET_SIZE.hairModel, onProgress, mode);
  }

  /** Segmentasi orang (latar belakang = 1 − mask). */
  static createPerson(assets: VisionAssets, onProgress?: (fraction: number) => void): Promise<HairSegmenter> {
    return HairSegmenter.load(assets, 'selfie_segmenter.tflite', ASSET_SIZE.personModel, onProgress, 'VIDEO');
  }

  private static async load(
    assets: VisionAssets,
    file: string,
    size: number,
    onProgress: ((fraction: number) => void) | undefined,
    mode: 'VIDEO' | 'IMAGE',
  ): Promise<HairSegmenter> {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const model = await fetchBytes(`${assets.base}${file}`, size, onProgress);
    const { task, delegate } = await withDelegate((d) =>
      ImageSegmenter.createFromOptions(assets.fileset, {
        baseOptions: { modelAssetBuffer: model, delegate: d },
        runningMode: mode,
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      }),
    );
    return new HairSegmenter(task, delegate);
  }

  /** `tMs` harus naik monoton. Mengembalikan null bila model tidak menghasilkan mask. */
  segment(video: HTMLVideoElement, tMs: number): HairMask | null {
    let out: HairMask | null = null;
    this.seg.segmentForVideo(video, tMs, (result) => (out = this.copyMask(result)));
    return out;
  }

  /** Hanya untuk segmenter mode IMAGE. */
  segmentImage(image: HTMLCanvasElement): HairMask | null {
    let out: HairMask | null = null;
    this.seg.segment(image, (result) => (out = this.copyMask(result)));
    return out;
  }

  /** Mask hanya valid di dalam callback; salin ke buffer milik kita sebelum keluar. */
  private copyMask(result: ImageSegmenterResult): HairMask | null {
    const masks = result.confidenceMasks;
    // Dua kanal (indeks 0 = latar, 1 = kelas); satu kanal = langsung peluang kelas.
    const mask = masks?.[masks.length > 1 ? 1 : 0];
    if (!mask) return null;
    const src = mask.getAsFloat32Array();
    if (this.buf.length !== src.length) this.buf = new Uint8Array(src.length);
    for (let i = 0; i < src.length; i++) this.buf[i] = src[i]! * 255;
    return { width: mask.width, height: mask.height, data: this.buf };
  }

  close(): void {
    this.seg.close();
  }
}
