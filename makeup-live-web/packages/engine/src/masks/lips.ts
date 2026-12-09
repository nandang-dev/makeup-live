// Geometri bibir dari indeks landmark MediaPipe Face Mesh.
// Mask bibir = poligon luar dikurangi poligon dalam (rongga mulut), supaya gigi dan lidah tidak ikut diwarnai.

/** Kontur luar bibir, searah jarum jam mulai sudut kiri (61). */
export const LIP_OUTER: readonly number[] = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];

/** Kontur dalam bibir (tepi rongga mulut), searah jarum jam mulai sudut kiri dalam (78). */
export const LIP_INNER: readonly number[] = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Segitiga kipas (fan) dari titik berat kontur: [cx,cy, a.x,a.y, b.x,b.y, ...].
 * Kontur bibir berbentuk "bintang" terhadap titik beratnya, jadi kipas menutupi poligon dengan benar.
 * `scale` memperbesar/memperkecil kontur dari titik beratnya (1 = apa adanya).
 */
export function fanTriangles(
  points: Float32Array,
  ring: readonly number[],
  out?: Float32Array,
  scale = 1,
): Float32Array {
  const n = ring.length;
  const size = n * 6;
  const tri = out && out.length >= size ? out : new Float32Array(size);
  let cx = 0;
  let cy = 0;
  for (const i of ring) {
    cx += points[i * 2]!;
    cy += points[i * 2 + 1]!;
  }
  cx /= n;
  cy /= n;
  for (let k = 0; k < n; k++) {
    const a = ring[k]!;
    const b = ring[(k + 1) % n]!;
    const o = k * 6;
    tri[o] = cx;
    tri[o + 1] = cy;
    tri[o + 2] = cx + (points[a * 2]! - cx) * scale;
    tri[o + 3] = cy + (points[a * 2 + 1]! - cy) * scale;
    tri[o + 4] = cx + (points[b * 2]! - cx) * scale;
    tri[o + 5] = cy + (points[b * 2 + 1]! - cy) * scale;
  }
  return tri;
}

export function ringBounds(points: Float32Array, ring: readonly number[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const i of ring) {
    const x = points[i * 2]!;
    const y = points[i * 2 + 1]!;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** Uji titik-dalam-poligon (ray casting). */
export function pointInRing(points: Float32Array, ring: readonly number[], x: number, y: number): boolean {
  let inside = false;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const xi = points[ring[k]! * 2]!;
    const yi = points[ring[k]! * 2 + 1]!;
    const xj = points[ring[j]! * 2]!;
    const yj = points[ring[j]! * 2 + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Titik ada di area bibir (di dalam kontur luar, di luar rongga mulut). */
export function isOnLips(points: Float32Array, x: number, y: number): boolean {
  return pointInRing(points, LIP_OUTER, x, y) && !pointInRing(points, LIP_INNER, x, y);
}
