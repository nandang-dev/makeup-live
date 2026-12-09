// Lokalisasi ringan tanpa paket tambahan: kamus per bahasa (bertipe, kunci wajib lengkap), plural lewat
// Intl.PluralRules (Arab punya 6 bentuk), angka diformat sesuai bahasa, arah teks RTL untuk Arab.
import { create } from 'zustand';
import { ar } from './messages/ar';
import { en } from './messages/en';
import { id, type MessageKey, type Messages } from './messages/id';

export type Locale = 'id' | 'en' | 'ar';
export type { MessageKey };

export interface LocaleInfo {
  code: Locale;
  /** Nama bahasa dalam bahasanya sendiri (untuk pemilih bahasa). */
  name: string;
  /** Label singkat di tombol. */
  short: string;
  dir: 'ltr' | 'rtl';
  /** Tag BCP 47 untuk Intl (angka, mata uang, plural). */
  intl: string;
}

export const LOCALES: readonly LocaleInfo[] = [
  { code: 'id', name: 'Bahasa Indonesia', short: 'ID', dir: 'ltr', intl: 'id-ID' },
  { code: 'en', name: 'English', short: 'EN', dir: 'ltr', intl: 'en-US' },
  // Angka Latin dikunci: default digit untuk `ar` berbeda antar browser/versi ICU, dan harga di toko online
  // berbahasa Arab umumnya memakai angka Latin.
  { code: 'ar', name: 'العربية', short: 'ع', dir: 'rtl', intl: 'ar-u-nu-latn' },
];

export const DEFAULT_LOCALE: Locale = 'id';
const STORAGE_KEY = 'makeup-live.lang';
const DICTS: Record<Locale, Messages> = { id, en, ar };

export function isLocale(v: unknown): v is Locale {
  return v === 'id' || v === 'en' || v === 'ar';
}

export function localeInfo(locale: Locale): LocaleInfo {
  return LOCALES.find((l) => l.code === locale)!;
}

/** Urutan: `?lang=` → pilihan tersimpan → bahasa browser → Indonesia. */
export function detectLocale(search: string, saved: string | null, browser: readonly string[]): Locale {
  const fromUrl = new URLSearchParams(search).get('lang')?.toLowerCase();
  if (isLocale(fromUrl)) return fromUrl;
  if (isLocale(saved)) return saved;
  for (const tag of browser) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

export type Vars = Record<string, string | number>;

/** Terjemahkan satu kunci. Variabel `{nama}` diganti; angka diformat sesuai bahasa; `n` memilih bentuk plural. */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const info = localeInfo(locale);
  const entry = DICTS[locale][key];
  let template: string;
  if (typeof entry === 'string') {
    template = entry;
  } else {
    const n = typeof vars?.n === 'number' ? vars.n : 0;
    const rule = new Intl.PluralRules(info.intl).select(n);
    template = entry[rule] ?? entry.other;
  }
  if (!vars) return template;
  const num = new Intl.NumberFormat(info.intl);
  return template.replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = vars[name];
    if (v === undefined) return m;
    return typeof v === 'number' ? num.format(v) : v;
  });
}

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

function initialLocale(): Locale {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Mode privat / penyimpanan diblokir: abaikan.
  }
  return detectLocale(window.location.search, saved, navigator.languages ?? [navigator.language]);
}

/** Pasang bahasa & arah teks di <html> (huruf, pembaca layar, tata letak RTL). */
function applyDocument(locale: Locale): void {
  const info = localeInfo(locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = info.dir;
  document.querySelector('meta[name="description"]')?.setAttribute('content', translate(locale, 'meta.description'));
}

export const useLocaleStore = create<LocaleState>((set) => {
  const locale = initialLocale();
  applyDocument(locale);
  return {
    locale,
    setLocale: (next) => {
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // abaikan
      }
      applyDocument(next);
      set({ locale: next });
    },
  };
});

export type Translate = (key: MessageKey, vars?: Vars) => string;

/** Fungsi terjemah untuk bahasa aktif; komponen ikut dirender ulang saat bahasa diganti. */
export function useT(): Translate {
  const locale = useLocaleStore((s) => s.locale);
  return (key, vars) => translate(locale, key, vars);
}

export function useLocale(): Locale {
  return useLocaleStore((s) => s.locale);
}

/** Teks katalog yang bisa berbahasa ganda: ambil bahasa aktif, lalu `*` (tanpa bahasa), lalu Indonesia. */
export function pickText(text: Readonly<Record<string, string>>, locale: Locale): string {
  return text[locale] ?? text['*'] ?? text.id ?? Object.values(text)[0] ?? '';
}

/** Hanya terjemahan persis untuk bahasa aktif (null bila katalog tidak menyediakannya). */
export function exactText(text: Readonly<Record<string, string>>, locale: Locale): string | null {
  return text[locale] ?? null;
}
