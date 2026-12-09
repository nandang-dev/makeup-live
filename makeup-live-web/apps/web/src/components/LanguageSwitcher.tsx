import { LOCALES, useLocaleStore, useT } from '../i18n';

/** Pilih bahasa (Indonesia / English / العربية). Nama bahasa ditulis dalam bahasanya sendiri. */
export function LanguageSwitcher() {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const t = useT();
  return (
    <div className="lang" role="radiogroup" aria-label={t('lang.label')}>
      {LOCALES.map((l) => (
        <button
          key={l.code}
          type="button"
          role="radio"
          lang={l.code}
          aria-checked={locale === l.code}
          aria-label={l.name}
          title={l.name}
          className="lang__btn"
          onClick={() => setLocale(l.code)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
