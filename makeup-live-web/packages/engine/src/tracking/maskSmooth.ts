// Peredam kedip mask segmentasi (rambut/orang) antar frame.

/**
 * Rata-rata bergerak mask segmentasi dengan frame sebelumnya (3:2): tepi tidak berkedip, tetap cukup
 * cepat mengikuti gerak. Mengubah `d` di tempat; mengembalikan buffer "frame sebelumnya" berikutnya.
 */
export function smoothMask(d: Uint8Array, prev: Uint8Array | null): Uint8Array {
  if (!prev || prev.length !== d.length) return d.slice();
  for (let i = 0; i < d.length; i++) d[i] = (d[i]! * 3 + prev[i]! * 2) / 5;
  prev.set(d);
  return prev;
}
