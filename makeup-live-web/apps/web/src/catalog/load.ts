import type { Catalog } from './types';
import { CatalogError, validateCatalog } from './validate';

export const DEFAULT_CATALOG = 'demo';
const NAME = /^[a-z0-9-]{1,40}$/;

/** Nama katalog dari `?catalog=`; nilai aneh jatuh ke katalog bawaan (tidak pernah jadi path bebas). */
export function catalogNameFrom(search: string): string {
  const name = new URLSearchParams(search).get('catalog')?.trim().toLowerCase() ?? '';
  return NAME.test(name) ? name : DEFAULT_CATALOG;
}

export async function loadCatalog(name: string): Promise<Catalog> {
  let res: Response;
  try {
    res = await fetch(`/catalogs/${name}.json`, { cache: 'no-cache' });
  } catch {
    throw new Error('Gagal mengunduh katalog. Periksa koneksi internet, lalu coba lagi.');
  }
  if (res.status === 404) throw new Error(`Katalog "${name}" tidak ditemukan.`);
  if (!res.ok) throw new Error(`Gagal mengunduh katalog (HTTP ${res.status}).`);
  let raw: unknown;
  try {
    raw = await res.json();
  } catch {
    throw new CatalogError(['file bukan JSON yang valid']);
  }
  return validateCatalog(raw);
}
