import { describe, expect, it } from 'vitest';
import { fanTriangles, pointInRing, ringBounds } from './lips';

// Titik buatan: indeks 0..3 = persegi 0..10.
const square = new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]);
const ring = [0, 1, 2, 3];

function triArea(t: Float32Array, o: number): number {
  return Math.abs((t[o + 2]! - t[o]!) * (t[o + 5]! - t[o + 1]!) - (t[o + 4]! - t[o]!) * (t[o + 3]! - t[o + 1]!)) / 2;
}

describe('lips geometry', () => {
  it('fanTriangles menutupi seluruh poligon', () => {
    const t = fanTriangles(square, ring);
    expect(t.length).toBe(4 * 6);
    let area = 0;
    for (let k = 0; k < 4; k++) area += triArea(t, k * 6);
    expect(area).toBeCloseTo(100, 6);
    expect([t[0], t[1]]).toEqual([5, 5]);
  });

  it('fanTriangles memakai ulang buffer bila cukup', () => {
    const buf = new Float32Array(64);
    expect(fanTriangles(square, ring, buf)).toBe(buf);
  });

  it('pointInRing membedakan dalam/luar', () => {
    expect(pointInRing(square, ring, 5, 5)).toBe(true);
    expect(pointInRing(square, ring, 15, 5)).toBe(false);
  });

  it('ringBounds', () => {
    expect(ringBounds(square, ring)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });
});
