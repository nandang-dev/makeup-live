// Klasifikasi bentuk wajah dari landmark MediaPipe (2D, wajah menghadap depan).
// Tanpa model atau dataset tambahan: rasio jarak antar-landmark + aturan sederhana.
// Ambang di FACE_SHAPE_RULES masih tebakan awal dan perlu dikalibrasi dari uji nyata;
// karena itu metrik mentah ikut dikembalikan supaya bisa dicatat saat uji.

export type FaceShape = 'oval' | 'round' | 'square' | 'heart' | 'oblong';

export interface FaceMetrics {
  /** Panjang wajah (dahi atas mesh → dagu) / lebar tulang pipi. */
  lengthRatio: number;
  /** Lebar dahi / lebar tulang pipi. */
  foreheadRatio: number;
  /** Lebar rahang / lebar tulang pipi. */
  jawRatio: number;
  /** Sudut di ujung dagu antara kedua sudut rahang (derajat); kecil = dagu runcing. */
  chinAngle: number;
}

export interface FaceShapeResult {
  shape: FaceShape;
  metrics: FaceMetrics;
}

/** Indeks landmark yang dipakai. */
const L = {
  top: 10,
  chin: 152,
  cheekR: 234,
  cheekL: 454,
  foreheadR: 54,
  foreheadL: 284,
  jawR: 172,
  jawL: 397,
  nose: 1,
} as const;

/** Ambang klasifikasi; dievaluasi berurutan, aturan pertama yang cocok menang. */
export const FACE_SHAPE_RULES = {
  oblongMinLength: 1.25,
  heartMinForeheadToJaw: 0.95,
  heartMaxChinAngle: 112,
  squareMinJaw: 0.84,
  squareMinChinAngle: 124,
  roundMaxLength: 1.05,
} as const;

/** Batas wajah dianggap menghadap depan: geser hidung dari tengah pipi / lebar pipi. */
const MAX_YAW_OFFSET = 0.06;

function px(points: Float32Array, i: number): number {
  return points[i * 2]!;
}
function py(points: Float32Array, i: number): number {
  return points[i * 2 + 1]!;
}
function dist(points: Float32Array, a: number, b: number): number {
  return Math.hypot(px(points, a) - px(points, b), py(points, a) - py(points, b));
}

/** Wajah cukup lurus ke kamera untuk diukur (kemiringan kepala tidak masalah, menoleh masalah). */
export function isFrontal(points: Float32Array): boolean {
  const w = dist(points, L.cheekR, L.cheekL);
  if (w < 1) return false;
  const midX = (px(points, L.cheekR) + px(points, L.cheekL)) / 2;
  const midY = (py(points, L.cheekR) + py(points, L.cheekL)) / 2;
  // Proyeksikan hidung ke garis pipi supaya kepala miring (roll) tidak dianggap menoleh.
  const ux = (px(points, L.cheekL) - px(points, L.cheekR)) / w;
  const uy = (py(points, L.cheekL) - py(points, L.cheekR)) / w;
  const offset = (px(points, L.nose) - midX) * ux + (py(points, L.nose) - midY) * uy;
  return Math.abs(offset) / w <= MAX_YAW_OFFSET;
}

export function faceMetrics(points: Float32Array): FaceMetrics {
  const cheek = Math.max(1e-6, dist(points, L.cheekR, L.cheekL));
  const ax = px(points, L.jawR) - px(points, L.chin);
  const ay = py(points, L.jawR) - py(points, L.chin);
  const bx = px(points, L.jawL) - px(points, L.chin);
  const by = py(points, L.jawL) - py(points, L.chin);
  const cos = (ax * bx + ay * by) / Math.max(1e-6, Math.hypot(ax, ay) * Math.hypot(bx, by));
  return {
    lengthRatio: dist(points, L.top, L.chin) / cheek,
    foreheadRatio: dist(points, L.foreheadR, L.foreheadL) / cheek,
    jawRatio: dist(points, L.jawR, L.jawL) / cheek,
    chinAngle: (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI,
  };
}

export function classifyFaceShape(m: FaceMetrics): FaceShape {
  const r = FACE_SHAPE_RULES;
  if (m.lengthRatio >= r.oblongMinLength) return 'oblong';
  if (m.foreheadRatio / m.jawRatio >= r.heartMinForeheadToJaw && m.chinAngle <= r.heartMaxChinAngle) return 'heart';
  if (m.jawRatio >= r.squareMinJaw && m.chinAngle >= r.squareMinChinAngle) return 'square';
  if (m.lengthRatio <= r.roundMaxLength) return 'round';
  return 'oval';
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Mengumpulkan metrik dari banyak frame yang menghadap depan, lalu mengambil median
 * supaya hasil stabil terhadap getaran landmark dan ekspresi sesaat.
 */
export class FaceShapeAnalyzer {
  private samples: FaceMetrics[] = [];

  constructor(readonly needed = 45) {}

  /** Tambah satu frame; frame yang menoleh diabaikan. Mengembalikan true bila frame dipakai. */
  push(points: Float32Array): boolean {
    if (this.done || !isFrontal(points)) return false;
    this.samples.push(faceMetrics(points));
    return true;
  }

  get progress(): number {
    return Math.min(1, this.samples.length / this.needed);
  }

  get done(): boolean {
    return this.samples.length >= this.needed;
  }

  result(): FaceShapeResult | null {
    if (!this.done) return null;
    const metrics: FaceMetrics = {
      lengthRatio: median(this.samples.map((s) => s.lengthRatio)),
      foreheadRatio: median(this.samples.map((s) => s.foreheadRatio)),
      jawRatio: median(this.samples.map((s) => s.jawRatio)),
      chinAngle: median(this.samples.map((s) => s.chinAngle)),
    };
    return { shape: classifyFaceShape(metrics), metrics };
  }
}
