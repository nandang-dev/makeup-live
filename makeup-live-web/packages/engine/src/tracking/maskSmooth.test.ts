import { describe, expect, it } from 'vitest';
import { smoothMask } from './maskSmooth';

describe('smoothMask', () => {
  it('frame pertama apa adanya; berikutnya dicampur 3:2 dengan frame sebelumnya', () => {
    const a = new Uint8Array([0, 255]);
    let prev = smoothMask(a, null);
    expect([...a]).toEqual([0, 255]);
    const b = new Uint8Array([255, 0]);
    prev = smoothMask(b, prev);
    expect([...b]).toEqual([153, 102]);
    expect([...prev]).toEqual([153, 102]);
  });

  it('ukuran berubah = mulai ulang', () => {
    const prev = smoothMask(new Uint8Array([10, 20]), null);
    const c = new Uint8Array([1, 2, 3]);
    expect(smoothMask(c, prev)).not.toBe(prev);
    expect([...c]).toEqual([1, 2, 3]);
  });
});
