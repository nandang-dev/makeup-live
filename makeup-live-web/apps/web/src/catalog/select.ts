// Fungsi murni di atas katalog: cari produk/shade, filter per kategori & brand, ubah pilihan → parameter engine.
import type { EffectCategory, EffectParams } from '@makeup-live/engine';
import type { Brand, Catalog, CategoryCode, Product, Selection, Shade } from './types';

export type SelectionMap = Partial<Record<CategoryCode, Selection>>;

export function findShade(catalog: Catalog, sel: Selection): { product: Product; shade: Shade } | null {
  const product = catalog.products.find((p) => p.code === sel.product_code);
  const shade = product?.shades.find((s) => s.code === sel.shade_code);
  return product && shade ? { product, shade } : null;
}

/** Brand yang punya produk di kategori ini, urut sesuai daftar brands. */
export function brandsInCategory(catalog: Catalog, category: CategoryCode): Brand[] {
  const codes = new Set(catalog.products.filter((p) => p.category_code === category).map((p) => p.brand_code));
  return catalog.brands.filter((b) => codes.has(b.code));
}

/** Produk satu kategori; `brand` null = semua brand. */
export function productsFor(catalog: Catalog, category: CategoryCode, brand: string | null): Product[] {
  return catalog.products.filter((p) => p.category_code === category && (brand === null || p.brand_code === brand));
}

/** Cocokkan kata kunci ke brand, nama produk, nama shade, dan deskripsi (tanpa beda huruf besar/kecil). */
export function searchProducts(catalog: Catalog, products: Product[], query: string): Product[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products.filter((p) => {
    const brand = catalog.brands.find((b) => b.code === p.brand_code)?.name ?? '';
    const text = [brand, p.name, p.description ?? '', ...p.shades.map((s) => s.name)].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

const EFFECT_CATEGORIES: readonly EffectCategory[] = ['lipstick', 'blush', 'eyeshadow', 'eyebrow', 'hair'];

/** Parameter engine untuk setiap kategori (null = efek dilepas). Pilihan yang tidak ada di katalog diabaikan. */
export function effectsFor(catalog: Catalog, selection: SelectionMap): Record<EffectCategory, EffectParams | null> {
  const out = {} as Record<EffectCategory, EffectParams | null>;
  for (const cat of EFFECT_CATEGORIES) {
    const sel = selection[cat];
    const found = sel ? findShade(catalog, sel) : null;
    out[cat] =
      found && found.product.category_code === cat
        ? { hex: found.shade.hex, opacity: found.shade.opacity, finish: found.shade.finish }
        : null;
  }
  return out;
}

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

export function formatPrice(price: number | null): string | null {
  return price === null ? null : IDR.format(price);
}
