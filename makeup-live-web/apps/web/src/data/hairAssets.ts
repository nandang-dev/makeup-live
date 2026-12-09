// Aset gaya rambut untuk overlay 2D. Daftar dibaca dari public/overlays/hair/manifest.json saat runtime,
// jadi menambah gaya cukup menaruh PNG + entri manifest (dihasilkan alat ?tool=hair).
import type { OverlayAnchors } from '@makeup-live/engine';

export interface HairAsset {
  code: string;
  name: string;
  /** Tag gaya untuk dicocokkan dengan rekomendasi bentuk wajah (mis. `bob`, `pixie`). */
  tags: string[];
  src: string;
  anchors: OverlayAnchors;
  /** Asal foto + lisensinya, wajib diisi untuk aset dari dataset. */
  source: string;
}

export const HAIR_MANIFEST_URL = '/overlays/hair/manifest.json';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isVec = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const isAssetPath = (v: unknown): v is string => typeof v === 'string' && /^\/overlays\/hair\/[\w.-]+\.(png|webp|svg)$/.test(v);

/** Ambil entri yang valid saja; entri rusak dilewati dengan peringatan (aset tambahan tidak boleh mematikan app). */
export function parseHairManifest(raw: unknown): HairAsset[] {
  const styles = isObj(raw) && Array.isArray(raw.styles) ? raw.styles : [];
  const out: HairAsset[] = [];
  styles.forEach((s, i) => {
    const a = isObj(s) && isObj(s.anchors) ? s.anchors : null;
    if (
      !isObj(s) ||
      typeof s.code !== 'string' ||
      typeof s.name !== 'string' ||
      !isAssetPath(s.src) ||
      !a ||
      !isVec(a.forehead) ||
      !isVec(a.chin) ||
      !isVec(a.right) ||
      !isVec(a.left)
    ) {
      console.warn(`[makeup-live] manifest gaya rambut: entri ${i} tidak valid, dilewati`);
      return;
    }
    out.push({
      code: s.code,
      name: s.name,
      tags: Array.isArray(s.tags) ? s.tags.filter((t): t is string => typeof t === 'string') : [],
      src: s.src,
      anchors: { forehead: a.forehead, chin: a.chin, right: a.right, left: a.left },
      source: typeof s.source === 'string' ? s.source : '',
    });
  });
  return out;
}

export async function loadHairAssets(): Promise<HairAsset[]> {
  const res = await fetch(HAIR_MANIFEST_URL, { cache: 'no-cache' });
  // 404, atau fallback SPA yang mengembalikan index.html, berarti belum ada aset.
  if (res.status === 404 || !(res.headers.get('content-type') ?? '').includes('json')) return [];
  if (!res.ok) throw new Error(`Manifest gaya rambut gagal dimuat (HTTP ${res.status})`);
  return parseHairManifest(await res.json());
}
