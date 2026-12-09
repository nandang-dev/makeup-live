// Overlay 2D (hijab, gaya rambut): gambar ditempel ke wajah lewat transformasi affine dari 4 titik jangkar.
// Gambar mendefinisikan di mana dahi, dagu, dan kedua sisi wajah berada (piksel gambar); tiap frame
// affine dicocokkan (least squares) ke landmark yang sama, jadi overlay ikut bergeser, berskala,
// miring, dan menyempit saat kepala menoleh.

export type Vec2 = [number, number];

/** Titik jangkar di gambar overlay (piksel gambar, origin kiri-atas). */
export interface OverlayAnchors {
  /** Dahi atas (landmark 10). */
  forehead: Vec2;
  /** Ujung dagu (landmark 152). */
  chin: Vec2;
  /** Tepi wajah kanan subjek = sisi kiri gambar (landmark 234). */
  right: Vec2;
  /** Tepi wajah kiri subjek = sisi kanan gambar (landmark 454). */
  left: Vec2;
}

export interface OverlayParams {
  image: TexImageSource & { width: number; height: number };
  anchors: OverlayAnchors;
  /** Warna `#RRGGBB` untuk aset grayscale (abu 50% = warna persis); null = pakai warna asli gambar. */
  tint: string | null;
}

/** Indeks landmark untuk tiap jangkar, urutan sama dengan ANCHOR_KEYS. */
export const ANCHOR_LANDMARKS = [10, 152, 234, 454] as const;
export const ANCHOR_KEYS = ['forehead', 'chin', 'right', 'left'] as const;

/** Affine 2D: x' = a·x + b·y + c, y' = d·x + e·y + f. */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export function applyAffine(m: Affine, p: Vec2): Vec2 {
  return [m.a * p[0] + m.b * p[1] + m.c, m.d * p[0] + m.e * p[1] + m.f];
}

/** Selesaikan sistem 3×3 (aturan Cramer); null bila singular. */
function solve3(m: number[][], v: number[]): [number, number, number] | null {
  const det = (x: number[][]): number =>
    x[0]![0]! * (x[1]![1]! * x[2]![2]! - x[1]![2]! * x[2]![1]!) -
    x[0]![1]! * (x[1]![0]! * x[2]![2]! - x[1]![2]! * x[2]![0]!) +
    x[0]![2]! * (x[1]![0]! * x[2]![1]! - x[1]![1]! * x[2]![0]!);
  const d = det(m);
  if (Math.abs(d) < 1e-9) return null;
  const col = (k: number): number[][] => m.map((row, i) => row.map((val, j) => (j === k ? v[i]! : val)));
  return [det(col(0)) / d, det(col(1)) / d, det(col(2)) / d];
}

/**
 * Affine least-squares yang memetakan `src[i]` → `dst[i]` (minimal 3 titik tidak segaris).
 * Dengan 4 titik, galat dibagi rata sehingga satu landmark yang meleset tidak menarik seluruh overlay.
 */
export function fitAffine(src: readonly Vec2[], dst: readonly Vec2[]): Affine | null {
  if (src.length !== dst.length || src.length < 3) return null;
  // Normal equations: (AᵀA) p = Aᵀb, A baris = [x, y, 1]
  const ata = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const atbx = [0, 0, 0];
  const atby = [0, 0, 0];
  for (let i = 0; i < src.length; i++) {
    const row = [src[i]![0], src[i]![1], 1];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) ata[r]![c]! += row[r]! * row[c]!;
      atbx[r]! += row[r]! * dst[i]![0];
      atby[r]! += row[r]! * dst[i]![1];
    }
  }
  const px = solve3(ata, atbx);
  const py = solve3(ata, atby);
  if (!px || !py) return null;
  return { a: px[0], b: px[1], c: px[2], d: py[0], e: py[1], f: py[2] };
}

/** Affine dari jangkar gambar ke posisi landmark frame ini. */
export function overlayTransform(anchors: OverlayAnchors, points: Float32Array): Affine | null {
  const src = ANCHOR_KEYS.map((k) => anchors[k]);
  const dst = ANCHOR_LANDMARKS.map((i): Vec2 => [points[i * 2]!, points[i * 2 + 1]!]);
  return fitAffine(src, dst);
}

/** Empat sudut gambar setelah ditransformasi: kiri-atas, kanan-atas, kiri-bawah, kanan-bawah. */
export function overlayCorners(m: Affine, width: number, height: number): [Vec2, Vec2, Vec2, Vec2] {
  return [applyAffine(m, [0, 0]), applyAffine(m, [width, 0]), applyAffine(m, [0, height]), applyAffine(m, [width, height])];
}
