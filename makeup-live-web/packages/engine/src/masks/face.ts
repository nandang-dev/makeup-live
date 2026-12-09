// Geometri pipi (blush) dan kelopak (eyeshadow) dari indeks landmark MediaPipe Face Mesh.
// Semua koordinat = piksel video (origin kiri-atas). "Kanan subjek" = sisi kiri gambar kamera (belum di-mirror).

type Vec2 = [number, number];

/** Tepi wajah kanan/kiri subjek (untuk lebar wajah & lebar pipi saat kepala menoleh). */
/** Garis tepi wajah (dahi → kanan subjek → dagu → kiri), urutan melingkar. */
export const FACE_OVAL: readonly number[] = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150,
  136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
/** Sudut rahang (dipakai untuk lebar leher). */
export const JAW_ANGLE_R = 172;
export const JAW_ANGLE_L = 397;

export const FACE_EDGE_R = 234;
export const FACE_EDGE_L = 454;
/** Sudut luar mata kanan/kiri subjek (garis mata → kemiringan kepala). */
export const EYE_OUTER_R = 33;
export const EYE_OUTER_L = 263;

/** Apel pipi dan tulang pipi bawah mata, per sisi. */
const CHEEK_APPLE = { r: 50, l: 280 } as const;
const CHEEK_BONE = { r: 117, l: 346 } as const;

/** Garis bulu mata atas, dari sudut luar ke sudut dalam. */
export const UPPER_LID_R: readonly number[] = [33, 246, 161, 160, 159, 158, 157, 173, 133];
export const UPPER_LID_L: readonly number[] = [263, 466, 388, 387, 386, 385, 384, 398, 362];
/** Tepi bawah alis, dari ujung luar ke ujung dalam. */
export const BROW_LOWER_R: readonly number[] = [46, 53, 52, 65, 55];
export const BROW_LOWER_L: readonly number[] = [276, 283, 282, 295, 285];
/** Tepi atas alis, sejajar kolom dengan BROW_LOWER_* (ujung luar → ujung dalam). */
export const BROW_UPPER_R: readonly number[] = [70, 63, 105, 66, 107];
export const BROW_UPPER_L: readonly number[] = [300, 293, 334, 296, 336];
/** Celah mata (kelopak atas + bawah) untuk mengecualikan bola mata dari eyeshadow. */
export const EYE_RING_R: readonly number[] = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
export const EYE_RING_L: readonly number[] = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];

function pt(points: Float32Array, i: number): Vec2 {
  return [points[i * 2]!, points[i * 2 + 1]!];
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Lebar wajah (tepi ke tepi) dalam piksel; acuan skala semua efek wajah. */
export function faceWidth(points: Float32Array): number {
  return dist(pt(points, FACE_EDGE_R), pt(points, FACE_EDGE_L));
}

/** Kemiringan kepala (radian) dari garis kedua sudut luar mata. */
export function headRoll(points: Float32Array): number {
  const a = pt(points, EYE_OUTER_R);
  const b = pt(points, EYE_OUTER_L);
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** Elips blush satu pipi. `dir` = arah sumbu panjang (vektor satuan), mengarah ke luar-atas (pelipis). */
export interface CheekEllipse {
  cx: number;
  cy: number;
  /** Jari-jari sepanjang `dir`. */
  rx: number;
  /** Jari-jari tegak lurus `dir`. */
  ry: number;
  dir: Vec2;
}

/** Sudut naik blush ke arah pelipis (≈15°). */
const BLUSH_TILT = Math.tan((15 * Math.PI) / 180);

/**
 * Dua elips blush [kanan subjek, kiri subjek].
 * Lebar tiap sisi diukur dari pusat pipi ke tepi wajah sisi itu, jadi saat kepala menoleh
 * pipi yang menjauh ikut menyempit (perspektif) tanpa perlu estimasi pose 3D.
 */
/** `area` memperbesar/memperkecil elips blush (1 = bawaan). */
export function cheekEllipses(points: Float32Array, area = 1): [CheekEllipse, CheekEllipse] {
  const fw = faceWidth(points);
  const roll = headRoll(points);
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const norm = Math.hypot(1, BLUSH_TILT);

  const make = (apple: number, bone: number, edge: number, outward: -1 | 1): CheekEllipse => {
    // Arah keluar-atas di ruang wajah, lalu diputar mengikuti kemiringan kepala.
    const lx = outward / norm;
    const ly = -BLUSH_TILT / norm;
    const dir: Vec2 = [lx * cos - ly * sin, lx * sin + ly * cos];
    const base = lerp(pt(points, apple), pt(points, bone), 0.35);
    const rx = Math.max(1, dist(base, pt(points, edge)) * 0.6 * area);
    const ry = Math.max(1, fw * 0.075 * area);
    return { cx: base[0] + dir[0] * rx * 0.2, cy: base[1] + dir[1] * rx * 0.2, rx, ry, dir };
  };

  return [
    make(CHEEK_APPLE.r, CHEEK_BONE.r, FACE_EDGE_R, -1),
    make(CHEEK_APPLE.l, CHEEK_BONE.l, FACE_EDGE_L, 1),
  ];
}

/** Tinggi baris eyeshadow sebagai fraksi jarak garis bulu mata → alis, dan intensitasnya. */
const SHADOW_ROWS: readonly { h: number; v: number }[] = [
  { h: 0, v: 1 },
  { h: 0.3, v: 0.75 },
  { h: 0.62, v: 0 },
];

/** Titik pada polyline alis di parameter t (0 = ujung luar, 1 = ujung dalam). */
function polylineAt(points: Float32Array, ring: readonly number[], t: number): Vec2 {
  const f = Math.min(Math.max(t, 0), 1) * (ring.length - 1);
  const k = Math.min(Math.floor(f), ring.length - 2);
  return lerp(pt(points, ring[k]!), pt(points, ring[k + 1]!), f - k);
}

/** Jumlah verteks segitiga eyeshadow untuk kedua mata. */
export const EYESHADOW_VERTS = 2 * (SHADOW_ROWS.length - 1) * (UPPER_LID_R.length - 1) * 6;

/**
 * Mesh eyeshadow kedua mata: pita dari garis bulu mata atas memudar ke arah alis.
 * `pos` = [x,y,...] segitiga, `val` = intensitas per verteks (gradasi diinterpolasi GPU).
 * Mengikuti kelopak, jadi saat berkedip eyeshadow ikut turun menutupi kelopak yang tertutup.
 */
export function eyeshadowMesh(
  points: Float32Array,
  out?: { pos: Float32Array; val: Float32Array },
  area = 1,
): { pos: Float32Array; val: Float32Array } {
  const pos = out && out.pos.length >= EYESHADOW_VERTS * 2 ? out.pos : new Float32Array(EYESHADOW_VERTS * 2);
  const val = out && out.val.length >= EYESHADOW_VERTS ? out.val : new Float32Array(EYESHADOW_VERTS);
  let v = 0;

  const push = (p: Vec2, value: number): void => {
    pos[v * 2] = p[0];
    pos[v * 2 + 1] = p[1];
    val[v] = value;
    v++;
  };

  for (const [lid, brow] of [
    [UPPER_LID_R, BROW_LOWER_R],
    [UPPER_LID_L, BROW_LOWER_L],
  ] as const) {
    const n = lid.length;
    // grid[r][k]: baris r (bulu mata → atas), kolom k (luar → dalam)
    // `area` menaikkan/menurunkan batas atas gradasi (dibatasi supaya tidak menyentuh alis).
    const grid: Vec2[][] = SHADOW_ROWS.map(({ h }) =>
      lid.map((idx, k) => lerp(pt(points, idx), polylineAt(points, brow, k / (n - 1)), Math.min(h * area, 0.92))),
    );
    for (let r = 0; r < SHADOW_ROWS.length - 1; r++) {
      const v0 = SHADOW_ROWS[r]!.v;
      const v1 = SHADOW_ROWS[r + 1]!.v;
      for (let k = 0; k < n - 1; k++) {
        const a = grid[r]![k]!;
        const b = grid[r]![k + 1]!;
        const c = grid[r + 1]![k + 1]!;
        const d = grid[r + 1]![k]!;
        push(a, v0);
        push(b, v0);
        push(c, v1);
        push(a, v0);
        push(c, v1);
        push(d, v1);
      }
    }
  }
  return { pos, val };
}

/** Intensitas pensil alis per kolom (ujung luar → pangkal): pangkal lebih tipis seperti hasil pensil asli. */
const BROW_STRENGTH: readonly number[] = [0.85, 1, 1, 0.8, 0.5];

/** Jumlah verteks segitiga alis kedua sisi. */
export const BROW_VERTS = 2 * (BROW_UPPER_R.length - 1) * 6;

/**
 * Mesh alis kedua sisi: pita antara tepi atas dan bawah alis, dipecah per kolom (bukan kipas dari titik
 * tengah, karena alis melengkung dan kipas akan keluar dari bentuknya).
 */
export function browMesh(
  points: Float32Array,
  out?: { pos: Float32Array; val: Float32Array },
  area = 1,
): { pos: Float32Array; val: Float32Array } {
  const pos = out && out.pos.length >= BROW_VERTS * 2 ? out.pos : new Float32Array(BROW_VERTS * 2);
  const val = out && out.val.length >= BROW_VERTS ? out.val : new Float32Array(BROW_VERTS);
  let v = 0;
  // `area` menebalkan/menipiskan pita alis dari garis tengahnya.
  const push = (i: number, other: number, value: number): void => {
    const mx = (points[i * 2]! + points[other * 2]!) / 2;
    const my = (points[i * 2 + 1]! + points[other * 2 + 1]!) / 2;
    pos[v * 2] = mx + (points[i * 2]! - mx) * area;
    pos[v * 2 + 1] = my + (points[i * 2 + 1]! - my) * area;
    val[v] = value;
    v++;
  };
  for (const [up, lo] of [
    [BROW_UPPER_R, BROW_LOWER_R],
    [BROW_UPPER_L, BROW_LOWER_L],
  ] as const) {
    for (let k = 0; k < up.length - 1; k++) {
      const s0 = BROW_STRENGTH[k]!;
      const s1 = BROW_STRENGTH[k + 1]!;
      push(up[k]!, lo[k]!, s0);
      push(up[k + 1]!, lo[k + 1]!, s1);
      push(lo[k + 1]!, up[k + 1]!, s1);
      push(up[k]!, lo[k]!, s0);
      push(lo[k + 1]!, up[k + 1]!, s1);
      push(lo[k]!, up[k]!, s0);
    }
  }
  return { pos, val };
}
