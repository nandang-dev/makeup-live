// Unduh berkas dengan laporan progres (untuk layar loading). Hasilnya diserahkan langsung ke MediaPipe
// (blob URL / buffer), sehingga berkas tidak diunduh dua kali.

/** Laporan progres dinaikkan minimal sebesar ini (hindari render UI berlebihan). */
const MIN_STEP = 0.01;

/**
 * @param sizeHint ukuran berkas asli; dipakai bila server tidak memberi Content-Length yang bisa dipercaya
 *                 (mis. respons terkompresi: Content-Length = ukuran terkompresi, byte yang dibaca = ukuran asli).
 */
export async function fetchBytes(url: string, sizeHint: number, onProgress?: (fraction: number) => void): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal mengunduh ${url}: HTTP ${res.status}`);
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    onProgress?.(1);
    return buf;
  }
  const declared = Number(res.headers.get('content-length'));
  const encoded = !!res.headers.get('content-encoding');
  const total = !encoded && declared > 0 ? declared : sizeHint;

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let reported = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    const f = Math.min(0.99, loaded / total);
    if (f - reported >= MIN_STEP) {
      reported = f;
      onProgress?.(f);
    }
  }
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  onProgress?.(1);
  return out;
}

/** Gabungkan progres beberapa unduhan paralel, ditimbang menurut ukurannya. */
export function combineProgress(sizes: number[], onProgress: (fraction: number) => void): Array<(f: number) => void> {
  const total = sizes.reduce((a, b) => a + b, 0);
  const parts = sizes.map(() => 0);
  let reported = -1;
  return sizes.map((size, i) => (f: number) => {
    parts[i] = f * size;
    const sum = parts.reduce((a, b) => a + b, 0) / total;
    if (sum - reported >= MIN_STEP || sum === 1) {
      reported = sum;
      onProgress(sum);
    }
  });
}
