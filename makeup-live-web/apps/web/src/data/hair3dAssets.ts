// Gaya rambut 3D: daftar dibaca dari public/models/hair3d/manifest.json saat runtime.
// Manifest + GLB dihasilkan `node scripts/hair3d-extract.mjs <koleksi.glb>`.

export type HairLength = 'short' | 'medium' | 'long';

export interface Hair3DAsset {
  code: string;
  name: string;
  src: string;
  /** Pratinjau kotak (hasil scripts/hair3d-thumbs.mjs); null = belum ada. */
  thumb: string | null;
  length: HairLength;
  /** Koreksi posisi (cm, ruang wajah kanonik) bila model sedikit meleset. */
  offset?: [number, number, number];
  scale?: number;
}

export interface Hair3DManifest {
  occluder: string;
  /** Atribusi wajib (CC BY). */
  source: { title: string; author: string; license: string; url: string };
  styles: Hair3DAsset[];
}

export const HAIR3D_MANIFEST_URL = '/models/hair3d/manifest.json';

export const HAIR_LENGTH_LABEL: Record<HairLength, string> = { short: 'Pendek', medium: 'Sedang', long: 'Panjang' };

/** Warna rambut 3D bila belum ada shade Cat Rambut yang dipilih (hitam alami). */
export const DEFAULT_HAIR3D_COLOR = '#1b1512';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isModelPath = (v: unknown): v is string => typeof v === 'string' && /^\/models\/hair3d\/[\w.-]+\.glb$/.test(v);
const isThumbPath = (v: unknown): v is string => typeof v === 'string' && /^\/models\/hair3d\/thumbs\/[\w.-]+\.(png|webp)$/.test(v);
const isVec3 = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Entri rusak dilewati dengan peringatan; manifest tanpa penghalang kepala dianggap tidak ada. */
export function parseHair3DManifest(raw: unknown): Hair3DManifest | null {
  if (!isObj(raw) || !isModelPath(raw.occluder)) return null;
  const src = isObj(raw.source) ? raw.source : {};
  const styles: Hair3DAsset[] = [];
  (Array.isArray(raw.styles) ? raw.styles : []).forEach((s, i) => {
    if (!isObj(s) || typeof s.code !== 'string' || typeof s.name !== 'string' || !isModelPath(s.src)) {
      console.warn(`[makeup-live] manifest rambut 3D: entri ${i} tidak valid, dilewati`);
      return;
    }
    styles.push({
      code: s.code,
      name: s.name,
      src: s.src,
      thumb: isThumbPath(s.thumb) ? s.thumb : null,
      length: s.length === 'short' || s.length === 'long' ? s.length : 'medium',
      offset: isVec3(s.offset) ? s.offset : undefined,
      scale: typeof s.scale === 'number' && s.scale > 0 ? s.scale : undefined,
    });
  });
  if (!styles.length) return null;
  return {
    occluder: raw.occluder,
    source: { title: str(src.title), author: str(src.author), license: str(src.license), url: str(src.url) },
    styles,
  };
}

export async function loadHair3DManifest(): Promise<Hair3DManifest | null> {
  const res = await fetch(HAIR3D_MANIFEST_URL, { cache: 'no-cache' });
  // 404, atau fallback SPA yang mengembalikan index.html, berarti belum ada aset.
  if (res.status === 404 || !(res.headers.get('content-type') ?? '').includes('json')) return null;
  if (!res.ok) throw new Error(`Manifest rambut 3D gagal dimuat (HTTP ${res.status})`);
  return parseHair3DManifest(await res.json());
}
