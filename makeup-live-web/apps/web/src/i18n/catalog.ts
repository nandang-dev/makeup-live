// Teks katalog dalam bahasa aktif. Teks biasa (`*`) di katalog dianggap berbahasa Indonesia (bahasa bawaan
// katalog); bahasa lain tanpa terjemahan di katalog memakai terjemahan bawaan aplikasi.
import type { Category, Product } from '../catalog/types';
import { DEFAULT_LOCALE, type Locale, type Translate } from './index';

export function categoryName(category: Category, locale: Locale, t: Translate): string {
  const exact = category.name[locale];
  if (exact) return exact;
  if (locale === DEFAULT_LOCALE && category.name['*']) return category.name['*'];
  return t(`category.${category.code}`);
}

/** Deskripsi dari katalog dalam bahasa aktif; null = pakai ringkasan otomatis. */
export function productDescription(product: Product, locale: Locale): string | null {
  const d = product.description;
  if (!d) return null;
  return d[locale] ?? (locale === DEFAULT_LOCALE ? (d['*'] ?? null) : null);
}
