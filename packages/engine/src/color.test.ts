import { describe, expect, it } from 'vitest';
import { hexToLinear, hexToRgb, luminance, srgbToLinear } from './color';

describe('color', () => {
  it('hexToRgb membaca #RRGGBB dan RRGGBB', () => {
    expect(hexToRgb('#FF8000')).toEqual([1, 128 / 255, 0]);
    expect(hexToRgb('ff8000')).toEqual([1, 128 / 255, 0]);
  });

  it('hexToRgb menolak format lain', () => {
    expect(() => hexToRgb('#F80')).toThrow();
    expect(() => hexToRgb('merah')).toThrow();
  });

  it('srgbToLinear sesuai titik acuan', () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 6);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
  });

  it('putih linear berluminans 1, hitam 0', () => {
    const [r, g, b] = hexToLinear('#FFFFFF');
    expect(luminance(r, g, b)).toBeCloseTo(1, 6);
    expect(luminance(...hexToLinear('#000000'))).toBe(0);
  });
});
