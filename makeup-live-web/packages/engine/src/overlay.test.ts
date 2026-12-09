import { describe, expect, it } from 'vitest';
import { FACE_POINT_COUNT } from './tracking/faceTracker';
import { applyAffine, fitAffine, overlayCorners, overlayTransform, type OverlayAnchors, type Vec2 } from './overlay';

const anchors: OverlayAnchors = { forehead: [500, 300], chin: [500, 770], right: [310, 520], left: [690, 520] };

function facePoints(map: (p: Vec2) => Vec2): Float32Array {
  const pts = new Float32Array(FACE_POINT_COUNT * 2);
  const set = (i: number, p: Vec2): void => {
    const q = map(p);
    pts[i * 2] = q[0];
    pts[i * 2 + 1] = q[1];
  };
  set(10, anchors.forehead);
  set(152, anchors.chin);
  set(234, anchors.right);
  set(454, anchors.left);
  return pts;
}

describe('fitAffine', () => {
  it('memulihkan transformasi persis (skala + rotasi + geser)', () => {
    const ang = 0.3;
    const s = 0.6;
    const t = (p: Vec2): Vec2 => [
      s * (p[0] * Math.cos(ang) - p[1] * Math.sin(ang)) + 40,
      s * (p[0] * Math.sin(ang) + p[1] * Math.cos(ang)) - 15,
    ];
    const src: Vec2[] = [anchors.forehead, anchors.chin, anchors.right, anchors.left];
    const m = fitAffine(src, src.map(t))!;
    const q = applyAffine(m, [123, 456]);
    const e = t([123, 456]);
    expect(q[0]).toBeCloseTo(e[0], 6);
    expect(q[1]).toBeCloseTo(e[1], 6);
  });

  it('null untuk titik segaris atau jumlah tidak cocok', () => {
    expect(fitAffine([[0, 0], [1, 1], [2, 2]], [[0, 0], [1, 1], [2, 2]])).toBeNull();
    expect(fitAffine([[0, 0]], [[0, 0], [1, 1]])).toBeNull();
  });

  it('dengan 4 titik berderau, galat terbagi (tidak ada titik yang meleset jauh)', () => {
    const src: Vec2[] = [anchors.forehead, anchors.chin, anchors.right, anchors.left];
    const dst: Vec2[] = src.map((p, i) => [p[0] + (i === 0 ? 8 : 0), p[1]]);
    const m = fitAffine(src, dst)!;
    for (let i = 0; i < 4; i++) {
      const q = applyAffine(m, src[i]!);
      expect(Math.hypot(q[0] - dst[i]![0], q[1] - dst[i]![1])).toBeLessThan(8);
    }
  });
});

describe('overlayTransform', () => {
  it('wajah setengah ukuran di kanan-bawah → sudut gambar ikut', () => {
    const pts = facePoints((p) => [p[0] * 0.5 + 100, p[1] * 0.5 + 50]);
    const m = overlayTransform(anchors, pts)!;
    const [tl, , , br] = overlayCorners(m, 1000, 1200);
    expect(tl[0]).toBeCloseTo(100, 4);
    expect(tl[1]).toBeCloseTo(50, 4);
    expect(br[0]).toBeCloseTo(600, 4);
    expect(br[1]).toBeCloseTo(650, 4);
  });

  it('kepala menoleh (lebar menyempit) → overlay menyempit horizontal saja', () => {
    const pts = facePoints((p) => [500 + (p[0] - 500) * 0.7, p[1]]);
    const m = overlayTransform(anchors, pts)!;
    const [tl, tr] = overlayCorners(m, 1000, 1200);
    expect(tr[0] - tl[0]).toBeCloseTo(700, 3);
    expect(tl[1]).toBeCloseTo(0, 3);
  });
});
