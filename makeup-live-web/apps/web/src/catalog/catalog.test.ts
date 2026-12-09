import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogNameFrom, DEFAULT_CATALOG } from './load';
import { brandsInCategory, effectsFor, formatPrice, productsFor, searchProducts } from './select';
import { CatalogError, isSafeUrl, validateCatalog } from './validate';

function sample(): Record<string, unknown> {
  return {
    catalog_version: 1,
    theme: { app_name: 'Uji', primary_color: '#C2185B', logo_url: null },
    categories: [
      { code: 'blush', name: 'Blush', sort_order: 2 },
      { code: 'lipstick', name: 'Lipstik', sort_order: 1 },
    ],
    brands: [
      { code: 'a', name: 'Brand A' },
      { code: 'b', name: 'Brand B' },
    ],
    products: [
      {
        code: 'a-lip',
        brand_code: 'a',
        category_code: 'lipstick',
        name: 'Lip A',
        description: '  Lip cream ringan.  ',
        image_url: '/products/a-lip.webp',
        price: 89000,
        buy_url: 'https://example.com/a',
        shades: [{ code: 'red', name: 'Red', hex: '#9B1B30', opacity: 0.85, finish: 'glossy' }],
      },
      {
        code: 'b-blush',
        brand_code: 'b',
        category_code: 'blush',
        name: 'Blush B',
        price: null,
        shades: [{ code: 'peach', name: 'Peach', hex: '#F09A8A', opacity: 0.6 }],
      },
    ],
  };
}

function issuesOf(raw: unknown): string[] {
  try {
    validateCatalog(raw);
    return [];
  } catch (e) {
    expect(e).toBeInstanceOf(CatalogError);
    return (e as CatalogError).issues;
  }
}

describe('validateCatalog', () => {
  it('menerima katalog valid, urutkan kategori, finish bawaan matte', () => {
    const c = validateCatalog(sample());
    expect(c.categories.map((x) => x.code)).toEqual(['lipstick', 'blush']);
    expect(c.products[1]!.shades[0]!.finish).toBe('matte');
    expect(c.products[1]!.buy_url).toBeNull();
  });

  it('deskripsi & foto produk opsional; URL foto berbahaya ditolak', () => {
    const c = validateCatalog(sample());
    expect(c.products[0]!.description).toEqual({ '*': 'Lip cream ringan.' });
    expect(c.products[0]!.image_url).toBe('/products/a-lip.webp');
    expect(c.products[1]!.description).toBeNull();
    expect(c.products[1]!.image_url).toBeNull();
    const raw = sample();
    (raw.products as Record<string, unknown>[])[1]!.image_url = 'javascript:alert(1)';
    (raw.products as Record<string, unknown>[])[1]!.description = 42;
    (raw.categories as Record<string, unknown>[])[0]!.name = { indonesia: 'x' };
    const issues = issuesOf(raw);
    expect(issues.some((i) => i.startsWith('products[1].image_url'))).toBe(true);
    expect(issues.some((i) => i.startsWith('products[1].description'))).toBe(true);
    expect(issues.some((i) => i.startsWith('categories[0].name.indonesia'))).toBe(true);
  });

  it('teks per bahasa: kunci dipertahankan, entri kosong dibuang', () => {
    const raw = sample();
    (raw.categories as Record<string, unknown>[])[0]!.name = { id: 'Perona Pipi', en: 'Blush', ar: ' ' };
    const c = validateCatalog(raw);
    expect(c.categories.find((x) => x.code === 'blush')!.name).toEqual({ id: 'Perona Pipi', en: 'Blush' });
  });

  it('mengumpulkan semua masalah dengan path', () => {
    const raw = sample();
    const products = raw.products as Record<string, unknown>[];
    products[0]!.brand_code = 'zzz';
    (products[0]!.shades as Record<string, unknown>[])[0]!.hex = 'merah';
    products[1]!.category_code = 'eyeshadow';
    const issues = issuesOf(raw);
    expect(issues).toHaveLength(3);
    expect(issues.join('\n')).toContain('products[0].brand_code');
    expect(issues.join('\n')).toContain('products[0].shades[0].hex');
    expect(issues.join('\n')).toContain('products[1].category_code');
  });

  it('menolak URL berbahaya di buy_url', () => {
    const raw = sample();
    (raw.products as Record<string, unknown>[])[0]!.buy_url = 'javascript:alert(1)';
    expect(issuesOf(raw)[0]).toContain('products[0].buy_url');
  });

  it('menolak kode ganda dan kategori tak dikenal', () => {
    const raw = sample();
    (raw.brands as unknown[]).push({ code: 'a', name: 'Dup' });
    (raw.categories as unknown[]).push({ code: 'foundation', name: 'X' });
    const text = issuesOf(raw).join('\n');
    expect(text).toContain('"a" dipakai lebih dari sekali');
    expect(text).toContain('categories[2].code');
  });

  it('akar bukan objek', () => {
    expect(issuesOf([])).toEqual(['akar katalog harus objek JSON']);
  });
});

describe('isSafeUrl', () => {
  it('membedakan URL aman', () => {
    expect(isSafeUrl('https://x.id/a', false)).toBe(true);
    expect(isSafeUrl('/brand/logo.svg', true)).toBe(true);
    expect(isSafeUrl('/brand/logo.svg', false)).toBe(false);
    expect(isSafeUrl('//evil.com/x', true)).toBe(false);
    expect(isSafeUrl('data:text/html,hi', true)).toBe(false);
  });
});

describe('select', () => {
  const c = validateCatalog(sample());

  it('brand dan produk per kategori', () => {
    expect(brandsInCategory(c, 'lipstick').map((b) => b.code)).toEqual(['a']);
    expect(productsFor(c, 'blush', null)).toHaveLength(1);
    expect(productsFor(c, 'blush', 'a')).toHaveLength(0);
  });

  it('pilihan → parameter engine; pilihan tak dikenal diabaikan', () => {
    const fx = effectsFor(c, {
      lipstick: { product_code: 'a-lip', shade_code: 'red' },
      blush: { product_code: 'b-blush', shade_code: 'tidak-ada' },
    });
    expect(fx.lipstick).toEqual({ hex: '#9B1B30', opacity: 0.85, finish: 'glossy', area: 1 });
    expect(fx.blush).toBeNull();
    expect(fx.hair).toBeNull();
  });

  it('intensitas & area: opacity dikali (maks 1), nilai di luar batas dipotong', () => {
    const sel = { lipstick: { product_code: 'a-lip', shade_code: 'red' } };
    expect(effectsFor(c, sel, { lipstick: { intensity: 0.5, area: 1.2 } }).lipstick).toMatchObject({
      opacity: 0.425,
      area: 1.2,
    });
    expect(effectsFor(c, sel, { lipstick: { intensity: 9, area: 9 } }).lipstick).toMatchObject({ opacity: 1, area: 1.5 });
    expect(effectsFor(c, sel, { lipstick: { intensity: 0, area: 0 } }).lipstick).toMatchObject({
      opacity: 0.85 * 0.2,
      area: 0.5,
    });
  });

  it('pilihan produk dari kategori lain tidak dipasang', () => {
    const fx = effectsFor(c, { blush: { product_code: 'a-lip', shade_code: 'red' } });
    expect(fx.blush).toBeNull();
  });

  it('cari produk lewat brand, nama, shade, deskripsi', () => {
    const all = c.products;
    expect(searchProducts(c, all, '').map((p) => p.code)).toEqual(['a-lip', 'b-blush']);
    expect(searchProducts(c, all, 'brand')).toHaveLength(2);
    expect(searchProducts(c, all, 'blush').map((p) => p.code)).toEqual(['b-blush']);
    expect(searchProducts(c, all, 'RED').map((p) => p.code)).toEqual(['a-lip']);
    expect(searchProducts(c, all, 'ringan').map((p) => p.code)).toEqual(['a-lip']);
    expect(searchProducts(c, all, 'lip peach')).toHaveLength(0);
  });

  it('format harga rupiah', () => {
    expect(formatPrice(89000)).toMatch(/Rp\s?89\.000/);
    expect(formatPrice(null)).toBeNull();
    expect(formatPrice(89000, 'en-US')).toMatch(/IDR\s?89,000/);
  });
});

describe('catalogNameFrom', () => {
  it('nama valid dipakai, sisanya jatuh ke bawaan', () => {
    expect(catalogNameFrom('?catalog=wardah-demo')).toBe('wardah-demo');
    expect(catalogNameFrom('?catalog=../../etc/passwd')).toBe(DEFAULT_CATALOG);
    expect(catalogNameFrom('')).toBe(DEFAULT_CATALOG);
  });
});

describe('katalog di public/catalogs', () => {
  const dir = new URL('../../public/catalogs/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    it(`${file} valid`, () => {
      const c = validateCatalog(JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
      for (const cat of c.categories) expect(productsFor(c, cat.code, null).length).toBeGreaterThan(0);
    });
  }
});
