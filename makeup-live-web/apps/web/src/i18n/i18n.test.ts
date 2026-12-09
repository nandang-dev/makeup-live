import { describe, expect, it, vi } from 'vitest';
import { ar } from './messages/ar';
import { en } from './messages/en';
import { id } from './messages/id';

// Modul i18n menyentuh window/document/localStorage saat dimuat: stub dulu, baru impor dinamis.
vi.stubGlobal('window', { location: { search: '' } });
vi.stubGlobal('navigator', { languages: ['id-ID'], language: 'id-ID' });
vi.stubGlobal('document', { documentElement: {}, querySelector: () => null });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const { detectLocale, pickText, translate } = await import('./index');

describe('i18n', () => {
  it('kunci semua bahasa sama dengan kamus sumber', () => {
    const keys = Object.keys(id).sort();
    expect(Object.keys(en).sort()).toEqual(keys);
    expect(Object.keys(ar).sort()).toEqual(keys);
  });

  it('placeholder terjemahan sama dengan sumber', () => {
    const vars = (m: unknown): string[] =>
      [...new Set(JSON.stringify(m).match(/\{\w+\}/g) ?? [])].sort();
    for (const k of Object.keys(id) as (keyof typeof id)[]) {
      // Bentuk plural Arab "satu"/"dua" boleh tanpa {n}; cek bentuk `other` saja untuk plural.
      const pick = (m: unknown): unknown => (typeof m === 'string' ? m : (m as { other: string }).other);
      expect(vars(pick(en[k])), `en ${k}`).toEqual(vars(pick(id[k])));
      expect(vars(pick(ar[k])), `ar ${k}`).toEqual(vars(pick(id[k])));
    }
  });

  it('deteksi bahasa: URL → tersimpan → browser → Indonesia', () => {
    expect(detectLocale('?lang=ar', 'en', ['id'])).toBe('ar');
    expect(detectLocale('?lang=xx', 'en', ['ar'])).toBe('en');
    expect(detectLocale('', null, ['fr-FR', 'en-GB'])).toBe('en');
    expect(detectLocale('', null, ['fr-FR'])).toBe('id');
  });

  it('plural & angka sesuai bahasa', () => {
    expect(translate('en', 'product.colors', { n: 1 })).toBe('1 shade');
    expect(translate('en', 'product.colors', { n: 12 })).toBe('12 shades');
    expect(translate('id', 'product.colors', { n: 12 })).toBe('12 warna');
    expect(translate('ar', 'product.colors', { n: 2 })).toBe('لونان');
    expect(translate('ar', 'product.colors', { n: 5 })).toBe('5 ألوان');
    expect(translate('ar', 'product.colors', { n: 12 })).toBe('12 لونًا');
  });

  it('teks katalog: bahasa aktif → tanpa bahasa → Indonesia', () => {
    expect(pickText({ id: 'Perona', en: 'Blush' }, 'en')).toBe('Blush');
    expect(pickText({ id: 'Perona' }, 'ar')).toBe('Perona');
    expect(pickText({ '*': 'Polos', id: 'Perona' }, 'en')).toBe('Polos');
  });
});
