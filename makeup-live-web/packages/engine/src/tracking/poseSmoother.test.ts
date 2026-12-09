import { describe, expect, it } from 'vitest';
import { PoseSmoother } from './poseSmoother';

/** Matriks kolom-mayor: rotasi sumbu Y sebesar `deg`, skala `s`, translasi `t`. */
function pose(deg: number, s: number, t: [number, number, number]): Float32Array {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a) * s;
  const n = Math.sin(a) * s;
  return new Float32Array([c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, t[0], t[1], t[2], 1]);
}

describe('PoseSmoother', () => {
  it('frame pertama dikembalikan utuh (rotasi, skala, translasi)', () => {
    const m = pose(30, 1.2, [3, -2, -45]);
    const out = new PoseSmoother().smooth(Float32Array.from(m), 0);
    for (let i = 0; i < 16; i++) expect(out[i]).toBeCloseTo(m[i]!, 4);
  });

  it('meredam getaran sudut kecil saat kepala diam', () => {
    const sm = new PoseSmoother();
    let maxDev = 0;
    for (let i = 0; i < 90; i++) {
      const out = sm.smooth(pose(i % 2 ? 2 : -2, 1, [0, 0, -50]), i / 30);
      // m[8] = sin(sudut): simpangan dari 0 derajat.
      if (i > 15) maxDev = Math.max(maxDev, Math.abs(out[8]!));
    }
    expect(maxDev).toBeLessThan(Math.sin((1 * Math.PI) / 180));
  });

  it('tetap ortonormal setelah disaring', () => {
    const sm = new PoseSmoother();
    let out: Float32Array = new Float32Array(16);
    for (let i = 0; i < 30; i++) out = sm.smooth(pose(i * 3, 1, [i, 0, -50]), i / 30);
    const col = (k: number) => [out[k * 4]!, out[k * 4 + 1]!, out[k * 4 + 2]!];
    const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    expect(dot(col(0), col(0))).toBeCloseTo(1, 4);
    expect(dot(col(1), col(1))).toBeCloseTo(1, 4);
    expect(dot(col(0), col(1))).toBeCloseTo(0, 4);
    expect(dot(col(0), col(2))).toBeCloseTo(0, 4);
  });

  it('tidak melompat saat kuaternion berganti tanda (putaran mendekati 180°)', () => {
    const sm = new PoseSmoother();
    let prev = sm.smooth(pose(170, 1, [0, 0, -50]), 0)[0]!;
    for (let i = 1; i <= 20; i++) {
      const cur = sm.smooth(pose(170 + i, 1, [0, 0, -50]), i / 30)[0]!;
      expect(Math.abs(cur - prev)).toBeLessThan(0.1);
      prev = cur;
    }
  });
});
