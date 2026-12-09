// Penghalus pose kepala (matriks 4×4 kolom-mayor = translasi · rotasi · skala seragam).
// Matriks dari MediaPipe bergetar sedikit tiap frame; elemen matriks tidak boleh disaring langsung
// (rotasinya jadi tidak ortonormal), jadi dipecah ke posisi, kuaternion, dan skala, disaring One Euro,
// lalu disusun ulang.
import { OneEuroArray, type OneEuroOptions } from './oneEuro';

/** Rotasi lebih "lengket" dari posisi: getaran sudut kecil paling terlihat di ujung rambut. */
const POSE_ONE_EURO: OneEuroOptions = { minCutoff: 1.2, beta: 0.04, dCutoff: 1 };

export class PoseSmoother {
  private readonly filter = new OneEuroArray(8, POSE_ONE_EURO);
  /** [px, py, pz, qx, qy, qz, qw, s] */
  private readonly v = new Float32Array(8);
  private readonly prevQ = new Float32Array(4);
  private hasPrev = false;

  reset(): void {
    this.filter.reset();
    this.hasPrev = false;
  }

  /** Haluskan `m` di tempat. `tSec` naik monoton. */
  smooth(m: Float32Array, tSec: number): Float32Array {
    const v = this.v;
    const s = Math.hypot(m[0]!, m[1]!, m[2]!);
    if (!(s > 0)) return m;
    v[0] = m[12]!;
    v[1] = m[13]!;
    v[2] = m[14]!;
    matToQuat(m, s, v);
    // q dan −q rotasi yang sama; jaga tanda tetap searah frame sebelumnya supaya filter tidak melompat.
    if (this.hasPrev && v[3]! * this.prevQ[0]! + v[4]! * this.prevQ[1]! + v[5]! * this.prevQ[2]! + v[6]! * this.prevQ[3]! < 0) {
      for (let i = 3; i < 7; i++) v[i] = -v[i]!;
    }
    v[7] = s;
    this.filter.filter(v, tSec);
    const qn = Math.hypot(v[3]!, v[4]!, v[5]!, v[6]!) || 1;
    for (let i = 3; i < 7; i++) v[i] = v[i]! / qn;
    this.prevQ.set(v.subarray(3, 7));
    this.hasPrev = true;
    compose(v, m);
    return m;
  }
}

/** Kuaternion dari bagian rotasi `m` (skala `s` dibuang), ditulis ke out[3..6]. */
function matToQuat(m: Float32Array, s: number, out: Float32Array): void {
  const m00 = m[0]! / s, m10 = m[1]! / s, m20 = m[2]! / s;
  const m01 = m[4]! / s, m11 = m[5]! / s, m21 = m[6]! / s;
  const m02 = m[8]! / s, m12 = m[9]! / s, m22 = m[10]! / s;
  const tr = m00 + m11 + m22;
  let x: number, y: number, z: number, w: number;
  if (tr > 0) {
    const k = 0.5 / Math.sqrt(tr + 1);
    w = 0.25 / k;
    x = (m21 - m12) * k;
    y = (m02 - m20) * k;
    z = (m10 - m01) * k;
  } else if (m00 > m11 && m00 > m22) {
    const k = 2 * Math.sqrt(1 + m00 - m11 - m22);
    w = (m21 - m12) / k;
    x = 0.25 * k;
    y = (m01 + m10) / k;
    z = (m02 + m20) / k;
  } else if (m11 > m22) {
    const k = 2 * Math.sqrt(1 + m11 - m00 - m22);
    w = (m02 - m20) / k;
    x = (m01 + m10) / k;
    y = 0.25 * k;
    z = (m12 + m21) / k;
  } else {
    const k = 2 * Math.sqrt(1 + m22 - m00 - m11);
    w = (m10 - m01) / k;
    x = (m02 + m20) / k;
    y = (m12 + m21) / k;
    z = 0.25 * k;
  }
  out[3] = x;
  out[4] = y;
  out[5] = z;
  out[6] = w;
}

function compose(v: Float32Array, m: Float32Array): void {
  const [px, py, pz, x, y, z, w, s] = v as unknown as [number, number, number, number, number, number, number, number];
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  m[0] = (1 - 2 * (yy + zz)) * s;
  m[1] = 2 * (xy + wz) * s;
  m[2] = 2 * (xz - wy) * s;
  m[3] = 0;
  m[4] = 2 * (xy - wz) * s;
  m[5] = (1 - 2 * (xx + zz)) * s;
  m[6] = 2 * (yz + wx) * s;
  m[7] = 0;
  m[8] = 2 * (xz + wy) * s;
  m[9] = 2 * (yz - wx) * s;
  m[10] = (1 - 2 * (xx + yy)) * s;
  m[11] = 0;
  m[12] = px;
  m[13] = py;
  m[14] = pz;
  m[15] = 1;
}
