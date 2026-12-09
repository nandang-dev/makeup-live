// Validasi katalog JSON. Katalog rusak harus gagal dengan pesan jelas (path + masalah), bukan layar kosong.
import type { Finish } from '@makeup-live/engine';
import type { Brand, Catalog, Category, CategoryCode, LocalizedText, Product, Shade } from './types';

const CATEGORY_CODES: readonly CategoryCode[] = ['lipstick', 'blush', 'eyeshadow', 'eyebrow', 'hair'];
const FINISHES: readonly Finish[] = ['matte', 'satin', 'glossy', 'shimmer'];
const HEX = /^#[0-9a-f]{6}$/i;
const CODE = /^[a-z0-9][a-z0-9-]*$/;
/** Kunci bahasa di teks berbahasa ganda: kode ISO 639-1 (mis. id, en, ar). */
const LANG = /^[a-z]{2}$/;

export class CatalogError extends Error {
  constructor(readonly issues: string[]) {
    super(`Katalog tidak valid:\n- ${issues.join('\n- ')}`);
    this.name = 'CatalogError';
  }
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** URL aman untuk href/src: http(s) absolut atau path relatif situs. Menolak `javascript:` dan sejenisnya. */
export function isSafeUrl(v: string, allowRelative: boolean): boolean {
  if (allowRelative && v.startsWith('/') && !v.startsWith('//')) return true;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

class Reader {
  readonly issues: string[] = [];

  fail(path: string, msg: string): void {
    this.issues.push(`${path}: ${msg}`);
  }

  str(o: Obj, key: string, path: string): string {
    const v = o[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
    this.fail(`${path}.${key}`, 'wajib teks tidak kosong');
    return '';
  }

  code(o: Obj, key: string, path: string): string {
    const v = this.str(o, key, path);
    if (v && !CODE.test(v)) this.fail(`${path}.${key}`, `"${v}" hanya boleh huruf kecil, angka, dan tanda "-"`);
    return v;
  }

  url(o: Obj, key: string, path: string, allowRelative: boolean): string | null {
    const v = o[key];
    if (v === undefined || v === null || v === '') return null;
    if (typeof v !== 'string' || !isSafeUrl(v, allowRelative)) {
      this.fail(`${path}.${key}`, allowRelative ? 'harus URL http(s) atau path diawali "/"' : 'harus URL http(s)');
      return null;
    }
    return v;
  }

  /** Teks berbahasa ganda: teks biasa → `{ '*': teks }`, objek → per bahasa. Kosong = null. */
  text(o: Obj, key: string, path: string, required: boolean): LocalizedText | null {
    const v = o[key];
    if (typeof v === 'string' && v.trim()) return { '*': v.trim() };
    if (isObj(v)) {
      const out: Record<string, string> = {};
      for (const [lang, t] of Object.entries(v)) {
        if (!LANG.test(lang)) this.fail(`${path}.${key}.${lang}`, 'kunci bahasa harus 2 huruf kecil (mis. id, en, ar)');
        else if (typeof t !== 'string') this.fail(`${path}.${key}.${lang}`, 'harus teks');
        else if (t.trim()) out[lang] = t.trim();
      }
      if (Object.keys(out).length) return out;
    } else if (v !== undefined && v !== null && v !== '') {
      this.fail(`${path}.${key}`, 'harus teks atau objek per bahasa');
      return null;
    }
    if (required) this.fail(`${path}.${key}`, 'wajib teks tidak kosong');
    return null;
  }

  arr(o: Obj, key: string, path: string): unknown[] {
    const v = o[key];
    if (Array.isArray(v) && v.length) return v;
    this.fail(`${path}.${key}`, 'wajib array tidak kosong');
    return [];
  }

  unique(codes: string[], path: string): void {
    const seen = new Set<string>();
    for (const c of codes) {
      if (c && seen.has(c)) this.fail(path, `kode "${c}" dipakai lebih dari sekali`);
      seen.add(c);
    }
  }
}

function readShade(r: Reader, v: unknown, path: string): Shade {
  if (!isObj(v)) {
    r.fail(path, 'harus objek');
    return { code: '', name: '', hex: '#000000', opacity: 1, finish: 'matte', swatch_url: null };
  }
  const hex = r.str(v, 'hex', path);
  if (hex && !HEX.test(hex)) r.fail(`${path}.hex`, `"${hex}" harus format #RRGGBB`);
  const opacity = v.opacity;
  if (typeof opacity !== 'number' || !(opacity > 0 && opacity <= 1)) r.fail(`${path}.opacity`, 'harus angka 0 < x ≤ 1');
  const finish = v.finish ?? 'matte';
  if (!FINISHES.includes(finish as Finish)) r.fail(`${path}.finish`, `harus salah satu: ${FINISHES.join(', ')}`);
  return {
    code: r.code(v, 'code', path),
    name: r.str(v, 'name', path),
    hex,
    opacity: typeof opacity === 'number' ? opacity : 1,
    finish: finish as Finish,
    swatch_url: r.url(v, 'swatch_url', path, true),
  };
}

/** Periksa data mentah; lempar CatalogError berisi semua masalah sekaligus. */
export function validateCatalog(raw: unknown): Catalog {
  const r = new Reader();
  if (!isObj(raw)) throw new CatalogError(['akar katalog harus objek JSON']);
  if (raw.catalog_version !== 1) r.fail('catalog_version', 'harus 1');

  const themeRaw = isObj(raw.theme) ? raw.theme : (r.fail('theme', 'wajib objek'), {});
  const primary = r.str(themeRaw, 'primary_color', 'theme');
  if (primary && !HEX.test(primary)) r.fail('theme.primary_color', 'harus format #RRGGBB');
  const theme = {
    app_name: r.str(themeRaw, 'app_name', 'theme'),
    primary_color: primary,
    logo_url: r.url(themeRaw, 'logo_url', 'theme', true),
  };

  const categories: Category[] = r.arr(raw, 'categories', '').map((v, i) => {
    const path = `categories[${i}]`;
    if (!isObj(v)) return (r.fail(path, 'harus objek'), { code: 'lipstick', name: {}, sort_order: 0 });
    const code = r.str(v, 'code', path) as CategoryCode;
    if (code && !CATEGORY_CODES.includes(code)) r.fail(`${path}.code`, `harus salah satu: ${CATEGORY_CODES.join(', ')}`);
    const sort = typeof v.sort_order === 'number' ? v.sort_order : i;
    return { code, name: r.text(v, 'name', path, true) ?? {}, sort_order: sort };
  });
  r.unique(categories.map((c) => c.code), 'categories');

  const brands: Brand[] = r.arr(raw, 'brands', '').map((v, i) => {
    const path = `brands[${i}]`;
    if (!isObj(v)) return (r.fail(path, 'harus objek'), { code: '', name: '', logo_url: null });
    return { code: r.code(v, 'code', path), name: r.str(v, 'name', path), logo_url: r.url(v, 'logo_url', path, true) };
  });
  r.unique(brands.map((b) => b.code), 'brands');

  const brandCodes = new Set(brands.map((b) => b.code));
  const categoryCodes = new Set(categories.map((c) => c.code));
  const products: Product[] = r.arr(raw, 'products', '').map((v, i) => {
    const path = `products[${i}]`;
    if (!isObj(v)) {
      r.fail(path, 'harus objek');
      return {
        code: '',
        brand_code: '',
        category_code: 'lipstick',
        name: '',
        description: null,
        image_url: null,
        price: null,
        buy_url: null,
        shades: [],
      };
    }
    const brand_code = r.str(v, 'brand_code', path);
    if (brand_code && !brandCodes.has(brand_code)) r.fail(`${path}.brand_code`, `brand "${brand_code}" tidak ada di brands`);
    const category_code = r.str(v, 'category_code', path) as CategoryCode;
    if (category_code && !categoryCodes.has(category_code)) {
      r.fail(`${path}.category_code`, `kategori "${category_code}" tidak ada di categories`);
    }
    const price = v.price ?? null;
    if (price !== null && (typeof price !== 'number' || price < 0)) r.fail(`${path}.price`, 'harus angka ≥ 0 atau null');
    const shades = r.arr(v, 'shades', path).map((s, j) => readShade(r, s, `${path}.shades[${j}]`));
    r.unique(shades.map((s) => s.code), `${path}.shades`);
    return {
      code: r.code(v, 'code', path),
      brand_code,
      category_code,
      name: r.str(v, 'name', path),
      description: r.text(v, 'description', path, false),
      image_url: r.url(v, 'image_url', path, true),
      price: typeof price === 'number' ? price : null,
      buy_url: r.url(v, 'buy_url', path, false),
      shades,
    };
  });
  r.unique(products.map((p) => p.code), 'products');

  if (r.issues.length) throw new CatalogError(r.issues);
  return {
    catalog_version: 1,
    theme,
    categories: [...categories].sort((a, b) => a.sort_order - b.sort_order),
    brands,
    products,
  };
}
