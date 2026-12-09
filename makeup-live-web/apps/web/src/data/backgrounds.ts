// Pilihan latar belakang kamera. Latar gambar digambar prosedural (gradasi + bokeh lembut), tanpa berkas aset.

export type BackgroundCode = 'none' | 'blur' | 'studio' | 'blush' | 'sunset' | 'sage';

interface Preset {
  code: Exclude<BackgroundCode, 'none' | 'blur'>;
  label: string;
  /** Warna tengah → tepi gradasi radial, lalu warna bokeh. */
  inner: string;
  outer: string;
  bokeh: string;
}

const PRESETS: readonly Preset[] = [
  { code: 'studio', label: 'Studio', inner: '#f4f1ee', outer: '#b9b1aa', bokeh: '#ffffff' },
  { code: 'blush', label: 'Blush', inner: '#fbe3e6', outer: '#d98c9b', bokeh: '#fff4f6' },
  { code: 'sunset', label: 'Senja', inner: '#ffd8b0', outer: '#8e6fb3', bokeh: '#ffe9c9' },
  { code: 'sage', label: 'Sage', inner: '#e3ecdf', outer: '#7f9a7c', bokeh: '#f6fff2' },
];

export interface BackgroundOption {
  code: BackgroundCode;
  label: string;
  /** Latar CSS untuk tombol pilihan; null = ikon khusus (asli/buram). */
  swatch: string | null;
}

export const BACKGROUND_OPTIONS: readonly BackgroundOption[] = [
  { code: 'none', label: 'Latar asli', swatch: null },
  { code: 'blur', label: 'Buram', swatch: null },
  ...PRESETS.map((p) => ({
    code: p.code,
    label: p.label,
    swatch: `radial-gradient(circle at 50% 40%, ${p.inner}, ${p.outer})`,
  })),
];

const SIZE = 1024;
const cache = new Map<string, HTMLCanvasElement>();

/** Bilangan acak deterministik supaya posisi bokeh sama tiap kali dibuat. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Kanvas latar untuk preset (di-cache); null untuk 'none'/'blur'. */
export function backgroundImage(code: BackgroundCode): HTMLCanvasElement | null {
  const p = PRESETS.find((x) => x.code === code);
  if (!p) return null;
  const hit = cache.get(code);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(SIZE / 2, SIZE * 0.4, SIZE * 0.05, SIZE / 2, SIZE * 0.45, SIZE * 0.75);
  g.addColorStop(0, p.inner);
  g.addColorStop(1, p.outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  // Bokeh: lingkaran lembut transparan, lebih banyak di tepi supaya wajah tetap jadi fokus.
  const rand = rng(code.length * 7919 + p.inner.charCodeAt(1));
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const r = SIZE * (0.03 + rand() * 0.07);
    const b = ctx.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, `${p.bokeh}30`);
    b.addColorStop(0.7, `${p.bokeh}18`);
    b.addColorStop(1, `${p.bokeh}00`);
    ctx.fillStyle = b;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  cache.set(code, canvas);
  return canvas;
}
