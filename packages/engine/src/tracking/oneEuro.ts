// One Euro filter (Casiez dkk., 2012) untuk banyak nilai sekaligus (koordinat landmark).
// Diam → cutoff rendah (getaran diredam); bergerak cepat → cutoff naik (tidak tertinggal).

export interface OneEuroOptions {
  /** Cutoff minimum (Hz). Lebih kecil = lebih halus saat diam, tapi lebih "lengket". */
  minCutoff: number;
  /** Seberapa cepat cutoff naik mengikuti kecepatan (per satuan nilai/detik). */
  beta: number;
  /** Cutoff untuk turunan (Hz). */
  dCutoff: number;
}

export const DEFAULT_ONE_EURO: OneEuroOptions = { minCutoff: 1.5, beta: 0.02, dCutoff: 1 };

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuroArray {
  private x: Float32Array;
  private dx: Float32Array;
  private lastT = -1;

  constructor(readonly size: number, private readonly opt: OneEuroOptions = DEFAULT_ONE_EURO) {
    this.x = new Float32Array(size);
    this.dx = new Float32Array(size);
  }

  reset(): void {
    this.lastT = -1;
  }

  /** Saring `values` di tempat (in-place). `tSec` dalam detik, naik monoton. */
  filter(values: Float32Array, tSec: number): Float32Array {
    if (values.length !== this.size) throw new Error(`Ukuran ${values.length} ≠ ${this.size}`);
    if (this.lastT < 0 || tSec <= this.lastT) {
      this.x.set(values);
      this.dx.fill(0);
      this.lastT = tSec;
      return values;
    }
    const dt = tSec - this.lastT;
    this.lastT = tSec;
    const aD = alpha(this.opt.dCutoff, dt);
    for (let i = 0; i < this.size; i++) {
      const v = values[i]!;
      const prev = this.x[i]!;
      const d = (v - prev) / dt;
      const ed = this.dx[i]! + aD * (d - this.dx[i]!);
      this.dx[i] = ed;
      const a = alpha(this.opt.minCutoff + this.opt.beta * Math.abs(ed), dt);
      const out = prev + a * (v - prev);
      this.x[i] = out;
      values[i] = out;
    }
    return values;
  }
}
