import type { EngineStats } from '@makeup-live/engine';
import { useCallback, useEffect, useState } from 'react';
import { catalogNameFrom, DEFAULT_CATALOG, loadCatalog } from './catalog/load';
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
import { useDebugStore } from './store/debugStore';
import { useTryOnStore } from './store/tryOnStore';

type Boot = { kind: 'loading' } | { kind: 'error'; message: string; issues: string[] } | { kind: 'ready' };

/** Kendala perangkat yang bisa dicek sebelum kamera diminta. */
function deviceProblem(): string | null {
  if (!window.isSecureContext) return 'Kamera hanya bisa dipakai lewat HTTPS.';
  if (!navigator.mediaDevices?.getUserMedia) return 'Browser ini tidak mendukung akses kamera. Coba Chrome atau Safari terbaru.';
  if (!document.createElement('canvas').getContext('webgl2')) {
    return 'Browser ini belum mendukung WebGL2. Coba Chrome atau Safari versi terbaru.';
  }
  return null;
}

/** Judul tab, warna tema, dan noindex untuk katalog selain bawaan. */
function applyTheme(catalog: Catalog, catalogName: string): void {
  document.title = `${catalog.theme.app_name} · Demo / Showcase`;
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
  const problem = deviceProblem();
  return (
    <main className="intro">
      <span className="demo-badge">Demo / Showcase</span>
      <h1>{catalog.theme.app_name}</h1>
      <p className="intro__tag">Coba lipstik, blush, eyeshadow, dan warna rambut langsung di wajah Anda.</p>
      <p className="intro__privacy">
        Video kamera diproses langsung di perangkat ini dan <strong>tidak dikirim ke server mana pun</strong>.
      </p>
      {problem ? (
        <p className="intro__error">{problem}</p>
      ) : (
        <button type="button" className="intro__start" onClick={onStart}>
          Mulai kamera
        </button>
      )}
      <p className="disclaimer">
        Merek dan produk yang ditampilkan milik pemiliknya masing-masing; aplikasi ini tidak berafiliasi dengan mereka.
        Warna dan harga adalah perkiraan.
      </p>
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
        setBoot({
          kind: 'error',
          message: e instanceof CatalogError ? 'Katalog produk rusak.' : e instanceof Error ? e.message : String(e),
          issues: e instanceof CatalogError ? e.issues : [],
        });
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
        <span className="spinner" aria-label="Memuat katalog" />
      </main>
    );
  }
  if (boot.kind === 'error') {
    return (
      <main className="intro">
        <h1>Makeup Live</h1>
        <p className="intro__error">{boot.message}</p>
        {boot.issues.length > 0 && (
          <ul className="issues">
            {boot.issues.slice(0, 10).map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          Muat ulang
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
