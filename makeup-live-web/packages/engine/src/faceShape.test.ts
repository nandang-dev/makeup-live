import { describe, expect, it } from 'vitest';
import { classifyFaceShape, FaceShapeAnalyzer, faceMetrics, isFrontal, type FaceMetrics } from './faceShape';
import { FACE_POINT_COUNT } from './tracking/faceTracker';

interface FaceSpec {
  cheekW: number;
  length: number;
  foreheadW: number;
  jawW: number;
  /** Tinggi sudut rahang di atas dagu (makin besar → dagu makin runcing). */
  jawRise: number;
  noseDx?: number;
}

/** Wajah sintetis lurus, pusat (300, 300). */
function face(s: FaceSpec): Float32Array {
  const p = new Float32Array(FACE_POINT_COUNT * 2);
  const set = (i: number, x: number, y: number): void => {
    p[i * 2] = x;
    p[i * 2 + 1] = y;
  };
  const top = 300 - s.length / 2;
  const chin = 300 + s.length / 2;
  set(10, 300, top);
  set(152, 300, chin);
  set(234, 300 - s.cheekW / 2, 300);
  set(454, 300 + s.cheekW / 2, 300);
  set(54, 300 - s.foreheadW / 2, top + s.length * 0.15);
  set(284, 300 + s.foreheadW / 2, top + s.length * 0.15);
  set(172, 300 - s.jawW / 2, chin - s.jawRise);
  set(397, 300 + s.jawW / 2, chin - s.jawRise);
  set(1, 300 + (s.noseDx ?? 0), 300);
  return p;
}

const base: FaceSpec = { cheekW: 200, length: 230, foreheadW: 150, jawW: 150, jawRise: 50 };

describe('faceMetrics', () => {
  it('menghitung rasio dan sudut dagu', () => {
    const m = faceMetrics(face(base));
    expect(m.lengthRatio).toBeCloseTo(1.15);
    expect(m.foreheadRatio).toBeCloseTo(0.75);
    expect(m.jawRatio).toBeCloseTo(0.75);
    // atan(75/50) * 2 ≈ 112.6°
    expect(m.chinAngle).toBeCloseTo(112.62, 1);
  });

  it('tidak berubah bila kepala miring (roll)', () => {
    const p = face(base);
    const rot = new Float32Array(p.length);
    const a = (20 * Math.PI) / 180;
    for (let i = 0; i < FACE_POINT_COUNT; i++) {
      const x = p[i * 2]! - 300;
      const y = p[i * 2 + 1]! - 300;
      rot[i * 2] = 300 + x * Math.cos(a) - y * Math.sin(a);
      rot[i * 2 + 1] = 300 + x * Math.sin(a) + y * Math.cos(a);
    }
    const m0 = faceMetrics(p);
    const m1 = faceMetrics(rot);
    expect(m1.lengthRatio).toBeCloseTo(m0.lengthRatio, 3); // Float32: presisi terbatas
    expect(m1.chinAngle).toBeCloseTo(m0.chinAngle, 2);
    expect(isFrontal(rot)).toBe(true);
  });
});

describe('isFrontal', () => {
  it('menolak wajah yang menoleh', () => {
    expect(isFrontal(face(base))).toBe(true);
    expect(isFrontal(face({ ...base, noseDx: 30 }))).toBe(false);
  });
});

describe('classifyFaceShape', () => {
  const m = (o: Partial<FaceMetrics>): FaceMetrics => ({
    lengthRatio: 1.15,
    foreheadRatio: 0.7,
    jawRatio: 0.78,
    chinAngle: 118,
    ...o,
  });
  it('oval sebagai bawaan', () => expect(classifyFaceShape(m({}))).toBe('oval'));
  it('panjang', () => expect(classifyFaceShape(m({ lengthRatio: 1.32 }))).toBe('oblong'));
  it('hati: dahi lebar, dagu runcing', () =>
    expect(classifyFaceShape(m({ foreheadRatio: 0.78, jawRatio: 0.72, chinAngle: 105 }))).toBe('heart'));
  it('kotak: rahang lebar, dagu tumpul', () =>
    expect(classifyFaceShape(m({ jawRatio: 0.88, chinAngle: 130 }))).toBe('square'));
  it('bulat: pendek', () => expect(classifyFaceShape(m({ lengthRatio: 1.0 }))).toBe('round'));
});

describe('FaceShapeAnalyzer', () => {
  it('mengabaikan frame menoleh dan selesai setelah cukup sampel', () => {
    const a = new FaceShapeAnalyzer(5);
    expect(a.push(face({ ...base, noseDx: 40 }))).toBe(false);
    for (let i = 0; i < 4; i++) a.push(face(base));
    expect(a.done).toBe(false);
    expect(a.progress).toBeCloseTo(0.8);
    expect(a.result()).toBeNull();
    a.push(face(base));
    expect(a.done).toBe(true);
    expect(a.push(face(base))).toBe(false);
    expect(a.result()?.shape).toBe('oval');
  });

  it('median tahan terhadap satu frame aneh', () => {
    const a = new FaceShapeAnalyzer(5);
    for (let i = 0; i < 4; i++) a.push(face(base));
    a.push(face({ ...base, length: 400 }));
    expect(a.result()?.metrics.lengthRatio).toBeCloseTo(1.15);
  });
});
