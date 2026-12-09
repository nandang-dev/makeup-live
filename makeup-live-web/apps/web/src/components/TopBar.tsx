import type { CatalogTheme } from '../catalog/types';
import { useT } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Nama/logo app + label Demo / Showcase (wajib, D6). */
export function TopBar({ theme }: { theme: CatalogTheme }) {
  const t = useT();
  return (
    <header className="topbar">
      {theme.logo_url ? (
        <img className="topbar__logo" src={theme.logo_url} alt={theme.app_name} />
      ) : (
        <span className="topbar__name">{theme.app_name}</span>
      )}
      <span className="demo-badge">{t('app.demoBadge')}</span>
      <span className="topbar__end">
        <LanguageSwitcher />
      </span>
    </header>
  );
}
