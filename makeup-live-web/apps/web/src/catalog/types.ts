// Bentuk katalog JSON (overview.md §4). snake_case sengaja: sama dengan calon tabel Tahap 1.
import type { EffectCategory, Finish } from '@makeup-live/engine';

export type CategoryCode = EffectCategory;

/**
 * Teks yang bisa diterjemahkan. Di JSON boleh berupa teks biasa (disimpan dengan kunci `*`, bahasa tidak
 * diketahui) atau objek per bahasa, mis. `{ "id": "...", "en": "...", "ar": "..." }`.
 */
export type LocalizedText = Readonly<Record<string, string>>;

export interface CatalogTheme {
  app_name: string;
  primary_color: string;
  logo_url: string | null;
}

export interface Category {
  code: CategoryCode;
  /** Teks biasa = dipakai untuk semua bahasa yang tidak punya terjemahan bawaan aplikasi. */
  name: LocalizedText;
  sort_order: number;
}

export interface Brand {
  code: string;
  name: string;
  logo_url: string | null;
}

export interface Shade {
  code: string;
  name: string;
  hex: string;
  opacity: number;
  finish: Finish;
  swatch_url: string | null;
}

export interface Product {
  code: string;
  brand_code: string;
  category_code: CategoryCode;
  name: string;
  /** Deskripsi singkat untuk halaman detail; null = dibuat otomatis dari data produk. */
  description: LocalizedText | null;
  /** Foto produk (http(s) atau path situs); null = ilustrasi otomatis dari warna shade. */
  image_url: string | null;
  /** Rupiah; null = harga tidak ditampilkan. */
  price: number | null;
  /** Hanya http/https; null = tombol Beli disembunyikan. */
  buy_url: string | null;
  shades: Shade[];
}

export interface Catalog {
  catalog_version: 1;
  theme: CatalogTheme;
  categories: Category[];
  brands: Brand[];
  products: Product[];
}

/** Pilihan shade aktif satu kategori. */
export interface Selection {
  product_code: string;
  shade_code: string;
}
