import { describe, expect, it } from 'vitest';
import { cutoutHair } from './hairExtract';
import { FACE_POINT_COUNT } from './tracking/faceTracker';
import type { HairMask } from './tracking/hairSegmenter';

const W = 400;
const H = 400;

/** Wajah sintetis lurus: lebar 160 (x 120..280), dahi y=120, alis y=170, dagu y=320. */
function face(noseDx = 0): Float32Array {
  const p = new Float32Array(FACE_POINT_COUNT * 2);
  const set = (i: number, x: number, y: number): void => {
    p[i * 2] = x;
    p[i * 2 + 1] = y;
  };
  set(10, 200, 120);
  set(152, 200, 320);
  set(234, 120, 220);
  set(454, 280, 220);
  set(9, 200, 170);
  set(1, 200 + noseDx, 230);
  return p;
}

/** Mask setengah resolusi; `hair(x, y)` dalam piksel foto. */
function mask(hair: (x: number, y: number) => boolean): HairMask {
  const w = W / 2;
  const h = H / 2;
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = hair(x * 2 + 1, y * 2 + 1) ? 255 : 0;
  return { width: w, height: h, data };
}

/** Topi rambut di atas dahi + rambut panjang di kedua sisi. */
const longHair = (x: number, y: number): boolean => (y >= 60 && y < 140 && x >= 100 && x < 300) || (y >= 60 && y < 360 && ((x >= 90 && x < 130) || (x >= 270 && x < 310)));

describe('cutoutHair', () => {
  it('memotong rambut dan menggeser jangkar ke koordinat potongan', () => {
    const r = cutoutHair(face(), mask(longHair), W, H);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { x, y, width, height } = r.crop;
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
    expect(x + width).toBeLessThan(W);
    expect(r.alpha.length).toBe(width * height);
    expect(r.anchors.forehead).toEqual([200 - x, 120 - y]);
    expect(r.anchors.chin).toEqual([200 - x, 320 - y]);
    expect(r.anchors.right[0]).toBeLessThan(r.anchors.left[0]);
    // Tengah topi rambut buram penuh.
    expect(r.alpha[(100 - y) * width + (200 - x)]).toBe(255);
    expect(r.warnings).toEqual([]);
  });

  it('mengosongkan wajah bagian bawah walau mask menandainya rambut', () => {
    const r = cutoutHair(face(), mask((x, y) => longHair(x, y) || (x >= 170 && x < 230 && y >= 280 && y < 320)), W, H);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const at = (px: number, py: number): number => r.alpha[(py - r.crop.y) * r.crop.width + (px - r.crop.x)]!;
    expect(at(200, 300)).toBe(0); // "janggut" di dagu dibuang
    expect(at(200, 150)).toBe(0); // dahi tanpa poni tetap kosong
    expect(at(100, 300)).toBe(255); // rambut samping tetap
  });

  it('menolak wajah menoleh', () => {
    const r = cutoutHair(face(30), mask(longHair), W, H);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining('menghadap') });
  });

  it('menolak foto tanpa rambut cukup', () => {
    const r = cutoutHair(face(), mask((x, y) => x >= 190 && x < 210 && y >= 80 && y < 100), W, H);
    expect(r.ok).toBe(false);
  });

  it('memberi peringatan bila rambut menyentuh tepi foto', () => {
    const r = cutoutHair(face(), mask((x, y) => longHair(x, y) || (y < 140 && x >= 100 && x < 300)), W, H);
    expect(r.ok && r.warnings).toEqual(['Rambut terpotong tepi foto']);
  });
});
