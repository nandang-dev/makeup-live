import { describe, expect, it } from 'vitest';
import { OneEuroArray } from './oneEuro';

describe('OneEuroArray', () => {
  it('nilai pertama diteruskan apa adanya', () => {
    const f = new OneEuroArray(2);
    expect(Array.from(f.filter(new Float32Array([10, 20]), 0))).toEqual([10, 20]);
  });

  it('meredam getaran kecil saat diam', () => {
    const f = new OneEuroArray(1);
    let maxDev = 0;
    for (let i = 0; i < 120; i++) {
      const noisy = 100 + (i % 2 === 0 ? 2 : -2);
      const out = f.filter(new Float32Array([noisy]), i / 30)[0]!;
      if (i > 10) maxDev = Math.max(maxDev, Math.abs(out - 100));
    }
    expect(maxDev).toBeLessThan(1);
  });

  it('mengikuti gerakan besar tanpa tertinggal jauh', () => {
    const f = new OneEuroArray(1);
    let out = 0;
    for (let i = 0; i <= 30; i++) out = f.filter(new Float32Array([i * 20]), i / 30)[0]!;
    expect(600 - out).toBeLessThan(60);
  });

  it('reset memulai ulang dari nilai baru', () => {
    const f = new OneEuroArray(1);
    f.filter(new Float32Array([0]), 0);
    f.reset();
    expect(f.filter(new Float32Array([500]), 0.1)[0]).toBe(500);
  });
});
