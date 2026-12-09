// Fungsi murni di atas katalog: cari produk/shade, filter per kategori & brand, ubah pilihan → parameter engine.
import type { EffectCategory, EffectParams } from '@makeup-live/engine';
import type { Brand, Catalog, CategoryCode, Product, Selection, Shade } from './types';

export type SelectionMap = Partial<Record<CategoryCode, Selection>>;

/** Penyesuaian pengguna per kategori: pengali opacity shade dan luas area (1 = bawaan). */
export interface Adjust {
  intensity: number;
  area: number;
}
export type AdjustMap = Partial<Record<CategoryCode, Adjust>>;
export const DEFAULT_ADJUST: Adjust = { intensity: 1, area: 1 };
/** Batas slider; di luar ini efek jadi tidak wajar (terlalu tipis/luas). */
export const INTENSITY_RANGE = { min: 0.2, max: 1.5 } as const;
export const AREA_RANGE = { min: 0.5, max: 1.5 } as const;
/** Kategori yang punya pengaturan area (rambut hanya intensitas). */
export function hasArea(category: CategoryCode): boolean {
  return category !== 'hair';
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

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
    // Deskripsi semua bahasa ikut dicari: kata kunci bisa dalam bahasa mana pun.
    const desc = p.description ? Object.values(p.description) : [];
    const text = [brand, p.name, ...desc, ...p.shades.map((s) => s.name)].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

const EFFECT_CATEGORIES: readonly EffectCategory[] = ['lipstick', 'blush', 'eyeshadow', 'eyebrow', 'hair'];

/**
 * Parameter engine untuk setiap kategori (null = efek dilepas). Pilihan yang tidak ada di katalog diabaikan.
 * `adjust` mengalikan opacity shade (dibatasi ≤ 1) dan menentukan luas area.
 */
export function effectsFor(
  catalog: Catalog,
  selection: SelectionMap,
  adjust: AdjustMap = {},
): Record<EffectCategory, EffectParams | null> {
  const out = {} as Record<EffectCategory, EffectParams | null>;
  for (const cat of EFFECT_CATEGORIES) {
    const sel = selection[cat];
    const found = sel ? findShade(catalog, sel) : null;
    if (!found || found.product.category_code !== cat) {
      out[cat] = null;
      continue;
    }
    const a = adjust[cat] ?? DEFAULT_ADJUST;
    const intensity = clamp(a.intensity, INTENSITY_RANGE.min, INTENSITY_RANGE.max);
    out[cat] = {
      hex: found.shade.hex,
      opacity: Math.min(1, found.shade.opacity * intensity),
      finish: found.shade.finish,
      area: clamp(a.area, AREA_RANGE.min, AREA_RANGE.max),
    };
  }
  return out;
}

const priceFormats = new Map<string, Intl.NumberFormat>();

/** Harga rupiah dalam format bahasa `intl` (mis. `id-ID`, `en-US`, `ar`). */
export function formatPrice(price: number | null, intl = 'id-ID'): string | null {
  if (price === null) return null;
  let f = priceFormats.get(intl);
  if (!f) {
    f = new Intl.NumberFormat(intl, { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
    priceFormats.set(intl, f);
  }
  return f.format(price);
}
