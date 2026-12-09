import type { EngineStats } from '@makeup-live/engine';
import { useCallback, useEffect, useState } from 'react';
import { CatalogLoadError, catalogNameFrom, DEFAULT_CATALOG, loadCatalog } from './catalog/load';
import type { Catalog } from './catalog/types';
import { CatalogError } from './catalog/validate';
import { loadHairAssets } from './data/hairAssets';
import { loadHair3DManifest } from './data/hair3dAssets';
import { CameraActions } from './components/CameraActions';
import { CameraView } from './components/CameraView';
import { DebugPanel } from './components/DebugPanel';
import { StatsBadge } from './components/StatsBadge';
import { TopBar } from './components/TopBar';
import { TryOnPanel } from './components/TryOnPanel';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { useLocale, useT, type Translate } from './i18n';
import { useDebugStore } from './store/debugStore';
import { useTryOnStore } from './store/tryOnStore';

/** Galat disimpan mentah; pesannya diterjemahkan saat render (ikut ganti bahasa). */
type Boot = { kind: 'loading' } | { kind: 'error'; error: unknown } | { kind: 'ready' };

function bootMessage(e: unknown, t: Translate): string {
  if (e instanceof CatalogError) return t('boot.catalogBroken');
  if (e instanceof CatalogLoadError) {
    if (e.kind === 'network') return t('boot.catalogNetwork');
    if (e.kind === 'not-found') return t('boot.catalogNotFound', { name: e.catalogName });
    return t('boot.catalogHttp', { status: String(e.status) });
  }
  return e instanceof Error ? e.message : String(e);
}

/** Kendala perangkat yang bisa dicek sebelum kamera diminta. */
function deviceProblem(t: Translate): string | null {
  if (!window.isSecureContext) return t('device.https');
  if (!navigator.mediaDevices?.getUserMedia) return t('device.noCamera');
  if (!document.createElement('canvas').getContext('webgl2')) return t('device.noWebgl2');
  return null;
}

/** Judul tab, warna tema, dan noindex untuk katalog selain bawaan. */
function applyTheme(catalog: Catalog, catalogName: string): void {
  document.documentElement.style.setProperty('--accent', catalog.theme.primary_color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', catalog.theme.primary_color);
  if (catalogName !== DEFAULT_CATALOG && !document.querySelector('meta[name="robots"]')) {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
  }
}

function Intro({ catalog, onStart }: { catalog: Catalog; onStart: () => void }) {
  const t = useT();
  const problem = deviceProblem(t);
  return (
    <main className="intro">
      <div className="intro__lang">
        <LanguageSwitcher />
      </div>
      <span className="demo-badge">{t('app.demoBadge')}</span>
      <h1>{catalog.theme.app_name}</h1>
      <p className="intro__tag">{t('intro.tagline')}</p>
      <p className="intro__privacy">
        {t('intro.privacy')} <strong>{t('intro.privacyStrong')}</strong>.
      </p>
      {problem ? (
        <p className="intro__error">{problem}</p>
      ) : (
        <button type="button" className="intro__start" onClick={onStart}>
          {t('intro.start')}
        </button>
      )}
      <p className="disclaimer">{t('intro.disclaimer')}</p>
    </main>
  );
}

export function App() {
  const catalog = useTryOnStore((s) => s.catalog);
  const setCatalog = useTryOnStore((s) => s.setCatalog);
  const setHairAssets = useTryOnStore((s) => s.setHairAssets);
  const setHair3D = useTryOnStore((s) => s.setHair3D);
  const debug = useDebugStore((s) => s.enabled);
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  const [started, setStarted] = useState(false);
  const [stats, setStats] = useState<EngineStats | null>(null);
  const onStats = useCallback((s: EngineStats) => setStats(s), []);
  const t = useT();
  const locale = useLocale();

  // Judul tab mengikuti bahasa aktif.
  const appName = catalog?.theme.app_name;
  useEffect(() => {
    if (appName) document.title = `${appName} · ${t('app.demoBadge')}`;
    // `t` berganti tiap render; cukup ikut bahasa & nama app.
  }, [appName, locale]);

  useEffect(() => {
    const name = catalogNameFrom(window.location.search);
    let cancelled = false;
    loadCatalog(name).then(
      (c) => {
        if (cancelled) return;
        applyTheme(c, name);
        setCatalog(c);
        setBoot({ kind: 'ready' });
      },
      (e: unknown) => {
        if (cancelled) return;
        console.error('[makeup-live] katalog gagal dimuat', e);
        setBoot({ kind: 'error', error: e });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [setCatalog]);

  // Daftar gaya rambut dimuat terpisah: tidak memblokir aplikasi; gagal = daftar kosong.
  useEffect(() => {
    let cancelled = false;
    loadHairAssets()
      .then((a) => !cancelled && setHairAssets(a))
      .catch((e: unknown) => console.warn('[makeup-live] manifest gaya rambut gagal dimuat', e));
    loadHair3DManifest()
      .then((m) => !cancelled && setHair3D(m))
      .catch((e: unknown) => console.warn('[makeup-live] manifest rambut 3D gagal dimuat', e));
    return () => {
      cancelled = true;
    };
  }, [setHairAssets, setHair3D]);

  if (boot.kind === 'loading' || (boot.kind === 'ready' && !catalog)) {
    return (
      <main className="intro">
        <span className="spinner" aria-label={t('boot.loadingCatalog')} />
      </main>
    );
  }
  if (boot.kind === 'error') {
    const issues = boot.error instanceof CatalogError ? boot.error.issues : [];
    return (
      <main className="intro">
        <h1>Makeup Live</h1>
        <p className="intro__error">{bootMessage(boot.error, t)}</p>
        {issues.length > 0 && (
          // Rincian teknis untuk pengelola katalog (sengaja tidak diterjemahkan).
          <ul className="issues" lang="id" dir="ltr">
            {issues.slice(0, 10).map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          {t('boot.reload')}
        </button>
      </main>
    );
  }
  if (!catalog) return null;
  if (!started) return <Intro catalog={catalog} onStart={() => setStarted(true)} />;

  return (
    <main className="app">
      <div className="stage">
        <CameraView onStats={onStats} />
        <TopBar theme={catalog.theme} />
        <CameraActions />
        {debug && <StatsBadge stats={stats} />}
        {debug && <DebugPanel />}
      </div>
      <TryOnPanel />
    </main>
  );
}
