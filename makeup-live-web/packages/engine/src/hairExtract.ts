// Ekstraksi aset gaya rambut dari foto (alat ?tool=hair): landmark wajah memberi titik jangkar overlay,
// segmentasi rambut memberi alpha. Bagian murni (tanpa DOM) dipisah supaya bisa dites.

import { isFrontal } from './faceShape';
import { ANCHOR_KEYS, ANCHOR_LANDMARKS, type OverlayAnchors, type Vec2 } from './overlay';
import { FaceTracker } from './tracking/faceTracker';
import { HairSegmenter, type HairMask } from './tracking/hairSegmenter';
import { loadVision, type VisionAssets } from './tracking/vision';

/** Ambang peluang rambut → alpha (smoothstep), supaya tepi halus tapi latar tidak ikut. */
const ALPHA_LO = 0.35;
const ALPHA_HI = 0.65;
/** Minimal luas rambut (alpha penuh) relatif luas kotak wajah. */
const MIN_HAIR_COVERAGE = 0.25;
/** Margin potongan, relatif lebar wajah. */
const CROP_MARGIN = 0.15;
/** Batas bawah wajah yang dikosongkan dimulai dari antara alis (landmark 9). */
const BROW_CENTER = 9;
const CHIN = 152;
const EDGE_R = 234;
const EDGE_L = 454;

export interface HairCutout {
  /** Kotak potongan di foto asli (piksel). */
  crop: { x: number; y: number; width: number; height: number };
  /** Alpha 0..255 seukuran potongan, baris dari atas. */
  alpha: Uint8ClampedArray;
  /** Titik jangkar dalam koordinat potongan. */
  anchors: OverlayAnchors;
  /** Catatan kualitas yang tidak menggagalkan (mis. rambut terpotong tepi foto). */
  warnings: string[];
}

export type HairCutoutResult = ({ ok: true } & HairCutout) | { ok: false; reason: string };

const smoothstep = (lo: number, hi: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** Peluang rambut 0..1 di piksel foto (x, y), bilinear dari mask yang ukurannya bisa berbeda. */
function sampleMask(mask: HairMask, x: number, y: number, width: number, height: number): number {
  const mx = Math.min(mask.width - 1, Math.max(0, ((x + 0.5) * mask.width) / width - 0.5));
  const my = Math.min(mask.height - 1, Math.max(0, ((y + 0.5) * mask.height) / height - 0.5));
  const x0 = Math.floor(mx);
  const y0 = Math.floor(my);
  const x1 = Math.min(mask.width - 1, x0 + 1);
  const y1 = Math.min(mask.height - 1, y0 + 1);
  const fx = mx - x0;
  const fy = my - y0;
  const at = (xx: number, yy: number): number => mask.data[yy * mask.width + xx]!;
  const top = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const bottom = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
  return (top * (1 - fy) + bottom * fy) / 255;
}

/**
 * Potong rambut dari foto. `points` = landmark wajah (piksel foto), `mask` = hasil segmentasi rambut.
 * Wajah bagian bawah (alis ke dagu) dikosongkan: segmenter kadang menandai alis/janggut sebagai rambut,
 * dan wajah pengguna sendiri harus tetap terlihat di bawah overlay.
 */
export function cutoutHair(points: Float32Array, mask: HairMask, width: number, height: number): HairCutoutResult {
  if (!isFrontal(points)) return { ok: false, reason: 'Wajah tidak menghadap lurus ke kamera' };
  const p = (i: number): Vec2 => [points[i * 2]!, points[i * 2 + 1]!];

  // Sumbu wajah: u sepanjang pipi kanan→kiri subjek, v tegak lurus ke arah dagu.
  const [rx, ry] = p(EDGE_R);
  const [lx, ly] = p(EDGE_L);
  const faceW = Math.hypot(lx - rx, ly - ry);
  if (faceW < 40) return { ok: false, reason: 'Wajah terlalu kecil di foto' };
  const ux = (lx - rx) / faceW;
  const uy = (ly - ry) / faceW;
  const [bx, by] = p(BROW_CENTER);
  const [cx, cy] = p(CHIN);
  const lowerLen = Math.max(1, (cx - bx) * -uy + (cy - by) * ux);
  const halfW = faceW / 2;
  const centerU = ((rx + lx) / 2 - bx) * ux + ((ry + ly) / 2 - by) * uy;

  const full = new Uint8ClampedArray(width * height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let solid = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let a = smoothstep(ALPHA_LO, ALPHA_HI, sampleMask(mask, x, y, width, height));
      if (a <= 0) continue;
      // Setengah elips wajah bawah: lebar penuh di garis alis, menyempit ke dagu.
      const dx = x - bx;
      const dy = y - by;
      const v = dx * -uy + dy * ux;
      if (v > 0) {
        const u = (dx * ux + dy * uy - centerU) / halfW;
        if (u * u + (v / lowerLen) ** 2 < 1) a = 0;
      }
      if (a <= 0) continue;
      const val = Math.round(a * 255);
      full[y * width + x] = val;
      if (val >= 128) solid++;
      if (val >= 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const faceLen = Math.hypot(...sub(p(CHIN), p(10)));
  if (maxX < 0 || solid < MIN_HAIR_COVERAGE * faceW * faceLen) {
    return { ok: false, reason: 'Rambut tidak terdeteksi cukup jelas' };
  }

  const warnings: string[] = [];
  if (minX === 0 || minY === 0 || maxX === width - 1) warnings.push('Rambut terpotong tepi foto');

  // Kotak potongan = rambut ∪ titik jangkar, ditambah margin.
  const anchorPts = ANCHOR_LANDMARKS.map(p);
  for (const [ax, ay] of anchorPts) {
    minX = Math.min(minX, ax);
    maxX = Math.max(maxX, ax);
    minY = Math.min(minY, ay);
    maxY = Math.max(maxY, ay);
  }
  const margin = faceW * CROP_MARGIN;
  const x0 = Math.max(0, Math.floor(minX - margin));
  const y0 = Math.max(0, Math.floor(minY - margin));
  const x1 = Math.min(width, Math.ceil(maxX + margin) + 1);
  const y1 = Math.min(height, Math.ceil(maxY + margin) + 1);
  const cw = x1 - x0;
  const ch = y1 - y0;

  const alpha = new Uint8ClampedArray(cw * ch);
  for (let y = 0; y < ch; y++) alpha.set(full.subarray((y + y0) * width + x0, (y + y0) * width + x1), y * cw);

  const anchors = {} as OverlayAnchors;
  ANCHOR_KEYS.forEach((k, i) => {
    const [ax, ay] = anchorPts[i]!;
    anchors[k] = [round1(ax - x0), round1(ay - y0)];
  });
  return { ok: true, crop: { x: x0, y: y0, width: cw, height: ch }, alpha, anchors, warnings };
}

function sub(a: Vec2, b: Vec2): Vec2 {
  return [a[0] - b[0], a[1] - b[1]];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Sisi terpanjang foto saat diproses; foto lebih besar diperkecil (aset overlay tidak perlu lebih tajam). */
const MAX_SIDE = 1024;

export type HairAssetResult =
  | { ok: true; canvas: HTMLCanvasElement; anchors: OverlayAnchors; warnings: string[] }
  | { ok: false; reason: string };

/** Pemroses foto → aset gaya rambut (PNG transparan + jangkar). Semua jalan di browser. */
export class HairAssetExtractor {
  private constructor(
    private readonly assets: VisionAssets,
    private readonly face: FaceTracker,
    private readonly hair: HairSegmenter,
  ) {}

  static async create(assetBase = '/vendor/mediapipe/'): Promise<HairAssetExtractor> {
    const assets = await loadVision(assetBase);
    try {
      const [face, hair] = await Promise.all([
        FaceTracker.create(assets, 'IMAGE'),
        HairSegmenter.create(assets, undefined, 'IMAGE'),
      ]);
      return new HairAssetExtractor(assets, face, hair);
    } catch (e) {
      assets.release();
      throw e;
    }
  }

  extract(image: CanvasImageSource & { width: number; height: number }): HairAssetResult {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const src = document.createElement('canvas');
    src.width = Math.round(image.width * scale);
    src.height = Math.round(image.height * scale);
    const ctx = src.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ok: false, reason: 'Canvas 2D tidak tersedia' };
    ctx.drawImage(image, 0, 0, src.width, src.height);

    const sample = this.face.detectImage(src);
    if (!sample.found) return { ok: false, reason: 'Wajah tidak ditemukan' };
    const mask = this.hair.segmentImage(src);
    if (!mask) return { ok: false, reason: 'Segmentasi rambut gagal' };
    const cut = cutoutHair(sample.points, mask, src.width, src.height);
    if (!cut.ok) return cut;

    const { x, y, width, height } = cut.crop;
    const px = ctx.getImageData(x, y, width, height);
    for (let i = 0; i < cut.alpha.length; i++) px.data[i * 4 + 3] = cut.alpha[i]!;
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    out.getContext('2d')!.putImageData(px, 0, 0);
    return { ok: true, canvas: out, anchors: cut.anchors, warnings: cut.warnings };
  }

  close(): void {
    this.face.close();
    this.hair.close();
    this.assets.release();
  }
}
