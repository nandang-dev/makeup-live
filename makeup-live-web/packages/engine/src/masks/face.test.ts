import { describe, expect, it } from 'vitest';
import { FACE_POINT_COUNT } from '../tracking/faceTracker';
import {
  BROW_LOWER_L,
  BROW_LOWER_R,
  BROW_UPPER_L,
  BROW_UPPER_R,
  BROW_VERTS,
  browMesh,
  cheekEllipses,
  EYESHADOW_VERTS,
  eyeshadowMesh,
  faceWidth,
  headRoll,
  UPPER_LID_L,
  UPPER_LID_R,
} from './face';

/** Wajah sintetis lurus menghadap kamera: lebar 200 px, pusat x = 300. */
function syntheticFace(): Float32Array {
  const p = new Float32Array(FACE_POINT_COUNT * 2);
  const set = (i: number, x: number, y: number): void => {
    p[i * 2] = x;
    p[i * 2 + 1] = y;
  };
  set(234, 200, 300); // tepi wajah kanan subjek
  set(454, 400, 300);
  set(33, 230, 250); // sudut luar mata
  set(263, 370, 250);
  set(50, 250, 330); // apel pipi
  set(280, 350, 330);
  set(117, 245, 290); // tulang pipi
  set(346, 355, 290);
  UPPER_LID_R.forEach((idx, k) => set(idx, 230 + k * 6, 250 - Math.sin((k / 8) * Math.PI) * 8));
  UPPER_LID_L.forEach((idx, k) => set(idx, 370 - k * 6, 250 - Math.sin((k / 8) * Math.PI) * 8));
  BROW_LOWER_R.forEach((idx, k) => set(idx, 225 + k * 13, 215));
  BROW_LOWER_L.forEach((idx, k) => set(idx, 375 - k * 13, 215));
  BROW_UPPER_R.forEach((idx, k) => set(idx, 225 + k * 13, 205));
  BROW_UPPER_L.forEach((idx, k) => set(idx, 375 - k * 13, 205));
  return p;
}

describe('face geometry', () => {
  it('lebar wajah dan kemiringan kepala', () => {
    const p = syntheticFace();
    expect(faceWidth(p)).toBeCloseTo(200);
    expect(headRoll(p)).toBeCloseTo(0);
  });

  it('elips blush simetris, mengarah keluar-atas', () => {
    const [r, l] = cheekEllipses(syntheticFace());
    expect(r.cx).toBeLessThan(300);
    expect(l.cx).toBeGreaterThan(300);
    expect(r.cx + l.cx).toBeCloseTo(600, 4);
    expect(r.rx).toBeCloseTo(l.rx, 4);
    expect(r.dir[0]).toBeLessThan(0); // kanan subjek = kiri gambar
    expect(l.dir[0]).toBeGreaterThan(0);
    expect(r.dir[1]).toBeLessThan(0); // naik ke pelipis
    expect(Math.hypot(...r.dir)).toBeCloseTo(1, 6);
    // Pusat blush di antara mata dan tepi bawah pipi
    expect(r.cy).toBeGreaterThan(250);
    expect(r.cy).toBeLessThan(330);
  });

  it('pipi yang menjauh menyempit saat kepala menoleh', () => {
    const p = syntheticFace();
    p[454 * 2] = 330; // tepi wajah kiri subjek mendekat ke tengah (kepala menoleh)
    const [r, l] = cheekEllipses(p);
    expect(l.rx).toBeLessThan(r.rx);
  });

  it('elips ikut berputar bila kepala miring', () => {
    const p = syntheticFace();
    p[263 * 2 + 1] = 290; // mata kiri subjek lebih rendah → roll positif
    expect(headRoll(p)).toBeGreaterThan(0);
    const straight = cheekEllipses(syntheticFace())[1].dir;
    const tilted = cheekEllipses(p)[1].dir;
    expect(tilted[1]).toBeGreaterThan(straight[1]);
  });

  it('mesh eyeshadow: jumlah verteks, di atas garis bulu mata, gradasi 1 → 0', () => {
    const p = syntheticFace();
    const { pos, val } = eyeshadowMesh(p);
    expect(pos.length).toBe(EYESHADOW_VERTS * 2);
    expect(val.length).toBe(EYESHADOW_VERTS);
    let maxY = -Infinity;
    let minY = Infinity;
    for (let i = 0; i < EYESHADOW_VERTS; i++) {
      maxY = Math.max(maxY, pos[i * 2 + 1]!);
      minY = Math.min(minY, pos[i * 2 + 1]!);
    }
    expect(maxY).toBeLessThanOrEqual(250); // tidak turun ke bola mata
    expect(minY).toBeGreaterThan(215); // tidak menyentuh alis
    expect(Math.max(...val)).toBe(1);
    expect(Math.min(...val)).toBe(0);
  });

  it('mesh eyeshadow memakai ulang buffer', () => {
    const buf = { pos: new Float32Array(EYESHADOW_VERTS * 2), val: new Float32Array(EYESHADOW_VERTS) };
    const out = eyeshadowMesh(syntheticFace(), buf);
    expect(out.pos).toBe(buf.pos);
    expect(out.val).toBe(buf.val);
  });

  it('mesh alis: di antara tepi atas & bawah alis, pangkal lebih tipis dari lengkungan', () => {
    const { pos, val } = browMesh(syntheticFace());
    expect(pos.length).toBe(BROW_VERTS * 2);
    for (let i = 0; i < BROW_VERTS; i++) {
      expect(pos[i * 2 + 1]).toBeGreaterThanOrEqual(205);
      expect(pos[i * 2 + 1]).toBeLessThanOrEqual(215);
    }
    expect(Math.max(...val)).toBe(1);
    expect(Math.min(...val)).toBe(0.5);
  });

  it('area: blush membesar, eyeshadow naik, alis menebal', () => {
    const p = syntheticFace();
    const [r1] = cheekEllipses(p);
    const [r2] = cheekEllipses(p, 1.4);
    expect(r2.rx).toBeCloseTo(r1.rx * 1.4);
    expect(r2.ry).toBeCloseTo(r1.ry * 1.4);

    const top = (pos: Float32Array): number => {
      let m = Infinity;
      for (let i = 1; i < pos.length; i += 2) m = Math.min(m, pos[i]!);
      return m;
    };
    expect(top(eyeshadowMesh(p, undefined, 1.4).pos)).toBeLessThan(top(eyeshadowMesh(p).pos));
    // Dibatasi supaya tidak pernah menyentuh alis (y = 215), seluas apa pun area-nya.
    expect(top(eyeshadowMesh(p, undefined, 5).pos)).toBeGreaterThan(215);

    const span = (pos: Float32Array): number => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 1; i < pos.length; i += 2) {
        lo = Math.min(lo, pos[i]!);
        hi = Math.max(hi, pos[i]!);
      }
      return hi - lo;
    };
    expect(span(browMesh(p, undefined, 1.5).pos)).toBeCloseTo(span(browMesh(p).pos) * 1.5);
  });
});
