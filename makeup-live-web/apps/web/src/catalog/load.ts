import type { Catalog } from './types';
import { CatalogError, validateCatalog } from './validate';

export const DEFAULT_CATALOG = 'demo';
const NAME = /^[a-z0-9-]{1,40}$/;

/** Nama katalog dari `?catalog=`; nilai aneh jatuh ke katalog bawaan (tidak pernah jadi path bebas). */
export function catalogNameFrom(search: string): string {
  const name = new URLSearchParams(search).get('catalog')?.trim().toLowerCase() ?? '';
  return NAME.test(name) ? name : DEFAULT_CATALOG;
}

/** Gagal mengambil katalog (bukan isi rusak); `kind` diterjemahkan oleh UI. */
export class CatalogLoadError extends Error {
  constructor(
    readonly kind: 'network' | 'not-found' | 'http',
    readonly catalogName: string,
    readonly status = 0,
  ) {
    super(`Katalog "${catalogName}" gagal dimuat (${kind}${status ? ` ${status}` : ''})`);
    this.name = 'CatalogLoadError';
  }
}

export async function loadCatalog(name: string): Promise<Catalog> {
  let res: Response;
  try {
    res = await fetch(`/catalogs/${name}.json`, { cache: 'no-cache' });
  } catch {
    throw new CatalogLoadError('network', name);
  }
  if (res.status === 404) throw new CatalogLoadError('not-found', name, 404);
  if (!res.ok) throw new CatalogLoadError('http', name, res.status);
  let raw: unknown;
  try {
    raw = await res.json();
  } catch {
    throw new CatalogError(['file bukan JSON yang valid']);
  }
  return validateCatalog(raw);
}
